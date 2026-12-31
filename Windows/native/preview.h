#pragma once
#include "marker.h"
#include <thread>
#include <condition_variable>
#include <optional>
#include <deque>
#include <map>
#include <tuple>

namespace ui {
using Thumb = std::tuple<int, int, int, int, bool>;
struct Shot {
    int pet, clip, ratio;
    bool shaded;
    wstring color;
    double phase, facing = 0, weight = 1, x = 0, y = 0, hx = 0, hy = 0;
    bool tracking = false;
    float thumbnail = 0;
    bool settled = false;
    bool matches(const Shot &s) const {
        return pet == s.pet && clip == s.clip && ratio == s.ratio && shaded == s.shaded && color == s.color &&
               phase == s.phase && facing == s.facing && weight == s.weight && tracking == s.tracking &&
               x == s.x && y == s.y && hx == s.hx && hy == s.hy;
    }
    int width() const { return thumbnail ? 128 : clip == 3 ? 248 : 360; }
    int height() const { return thumbnail ? 140 : clip == 3 ? 212 : 312; }
    int baseline() const { return thumbnail ? 102 : height() / 2 + (clip == 3 ? 71 : 84); }
    const double *sample(Motion &vm) const {
        // The rig switches to its fine contour grid above 3. Use the same
        // geometry as macOS even when the output surface is only 1x or 2x.
        return vm.frame(5, animals[pet].key, clips[clip].key, phase, facing, shaded, color, weight, x, y, hx,
                        hy, tracking, 4);
    }
    void draw(Motion &vm, draw::Painter &painter, draw::Surface &dest, const double *paths = nullptr) const {
        dest.resize(width() * ratio, height() * ratio);
        if (!paths)
            paths = sample(vm);
        float scale = thumbnail ? thumbnail : clip == 14 ? 1.38f : 1.67f;
        painter.paint(dest, paths, width() * .5f * ratio, float(baseline() * ratio), scale * ratio);
    }
};
// A stationary pointer repeats 120 breathing poses every four seconds.
// Retain lossless path buffers, never VM pointers or full-size DPI bitmaps.
// Each phase has a fixed budget, so moving the mouse cannot grow the cache.
class IdleLoop {
    struct Entry {
        Shot shot{};
        std::vector<double> paths;
    };
    std::array<Entry, 120> slots{};

  public:
    const double *sample(Motion &vm, const Shot &shot) {
        if (!shot.settled || shot.clip != 3 || shot.thumbnail)
            return shot.sample(vm);
        auto &slot = slots[size_t(std::round(shot.phase * slots.size())) % slots.size()];
        if (!slot.paths.empty() && slot.shot.matches(shot))
            return slot.paths.data();
        const double *paths = shot.sample(vm);
        size_t count = size_t(paths[0]);
        if (count * sizeof(double) <= 32 * 1024 * 1024 / slots.size()) {
            slot.paths = std::vector<double>(paths, paths + count);
            slot.shot = shot;
        }
        return paths;
    }
};
using Sprite = std::shared_ptr<draw::Surface>;
struct Frame {
    Shot shot;
    Sprite sprite;
    unsigned serial = 0;
};

// A slow pose must never block pointer capture, resize, springs or desktop
// animation. Consume the newest gaze sample, discarding superseded requests.
// Static thumbnails are deduplicated and interleaved with live frames.
class Preview {
    std::mutex mutex;
    std::condition_variable wake;
    std::optional<Shot> latest, requested;
    std::deque<std::pair<Thumb, Shot>> queue;
    // One image per pose and size. A tint change replaces the displayed
    // sprite only once its new pixels have been painted.
    std::map<Thumb, std::pair<wstring, Sprite>> ready;
    unsigned revision = 0;
    Frame current{};
    std::thread worker;
    bool stopping = false, failed = false;
    void run() {
        Motion vm;
        vm.init();
        draw::Painter painter;
        Sprite spare;
        IdleLoop idle;
        bool lastWasHero = false;
        for (;;) {
            std::unique_lock<std::mutex> lock(mutex);
            wake.wait(lock, [&] { return stopping || latest || !queue.empty(); });
            if (stopping)
                return;
            if (latest && (!lastWasHero || queue.empty())) {
                Shot shot = std::move(*latest);
                latest.reset();
                lastWasHero = true;
                lock.unlock();
                if (!spare || spare.use_count() != 1)
                    spare = std::make_shared<draw::Surface>();
                shot.draw(vm, painter, *spare, idle.sample(vm, shot));
                lock.lock();
                current.shot = std::move(shot);
                current.sprite.swap(spare);
                current.serial++;
            } else {
                auto [key, shot] = queue.front();
                lastWasHero = false;
                lock.unlock();
                auto result = std::make_shared<draw::Surface>();
                shot.draw(vm, painter, *result);
                lock.lock();
                if (queue.empty() || queue.front().first != key || queue.front().second.color != shot.color)
                    continue;
                queue.pop_front();
                if (ready.size() >= 72 && ready.find(key) == ready.end())
                    ready.clear();
                ready[key] = {std::move(shot.color), std::move(result)};
                ++revision;
            }
        }
    }

  public:
    ~Preview() {
        if (!worker.joinable())
            return;
        {
            std::lock_guard<std::mutex> hold(mutex);
            stopping = true;
        }
        wake.notify_one();
        worker.join();
    }
    void start() {
        worker = std::thread([this] {
            HRESULT hr = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
            try {
                run();
            } catch (...) {
                std::lock_guard<std::mutex> hold(mutex);
                failed = true;
            }
            if (SUCCEEDED(hr))
                CoUninitialize();
        });
    }
    bool active() const { return worker.joinable(); }
    unsigned thumbnailRevision() {
        std::lock_guard<std::mutex> hold(mutex);
        check(!failed);
        return revision;
    }
    void clear() {
        std::lock_guard<std::mutex> hold(mutex);
        queue.clear();
        ++revision; // A waiting layer must enqueue its missing images again.
        latest.reset();
        requested.reset();
    }
    Sprite thumb(const Thumb &key, const Shot &shot, bool &pending) {
        std::lock_guard<std::mutex> hold(mutex);
        check(!failed);
        auto found = ready.find(key);
        Sprite previous = found == ready.end() ? nullptr : found->second.second;
        const bool missing = !previous || found->second.first != shot.color;
        pending |= missing;
        for (auto &entry : queue)
            if (entry.first == key) {
                entry.second.color = shot.color;
                return previous;
            }
        if (!missing)
            return previous;
        queue.emplace_back(key, shot);
        wake.notify_one();
        return previous;
    }
    Frame request(const Shot &shot) {
        std::lock_guard<std::mutex> hold(mutex);
        check(!failed);
        if (!requested || !requested->matches(shot)) {
            requested = latest = shot;
            wake.notify_one();
        }
        return current;
    }
};
} // namespace ui
