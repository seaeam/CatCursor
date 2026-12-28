#pragma once
#include "marker.h"
#include <thread>
#include <condition_variable>
#include <optional>
#include <deque>
#include <map>
#include <tuple>

namespace ui {
using Thumb = std::tuple<int, int, int, int, bool, wstring>;
struct Shot {
    int pet, clip, ratio;
    bool shaded;
    wstring color;
    double phase, facing = 0, weight = 1, x = 0, y = 0, hx = 0, hy = 0;
    bool tracking = false;
    float thumbnail = 0;
    int width() const { return thumbnail ? 128 : clip == 3 ? 232 : 360; }
    int height() const { return thumbnail ? 140 : clip == 3 ? 212 : 312; }
    int baseline() const { return thumbnail ? 102 : height() / 2 + (clip == 3 ? 71 : 84); }
    void draw(Motion &vm, draw::Painter &painter, draw::Surface &dest) const {
        dest.resize(width() * ratio, height() * ratio);
        auto paths = vm.frame(5, animals[pet].key, clips[clip].key, phase, facing, shaded, color, weight, x,
                              y, hx, hy, tracking, thumbnail ? 2 : std::min(3, ratio + 1));
        float scale = thumbnail ? thumbnail : clip == 14 ? 1.38f : 1.67f;
        painter.paint(dest, paths, width() * .5f * ratio, float(baseline() * ratio), scale * ratio);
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
    std::optional<Shot> latest;
    std::deque<std::pair<Thumb, Shot>> queue;
    std::map<Thumb, Sprite> ready;
    Frame current{};
    std::thread worker;
    bool stopping = false, failed = false;
    void run() {
        Motion vm;
        vm.init();
        draw::Painter painter;
        Sprite spare;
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
                shot.draw(vm, painter, *spare);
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
                if (!queue.empty() && queue.front().first == key)
                    queue.pop_front();
                if (ready.size() >= 72)
                    ready.clear();
                ready[key] = std::move(result);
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
    void clear() {
        std::lock_guard<std::mutex> hold(mutex);
        queue.clear();
        latest.reset();
    }
    Sprite thumb(const Thumb &key, const Shot &shot) {
        std::lock_guard<std::mutex> hold(mutex);
        check(!failed);
        auto found = ready.find(key);
        if (found != ready.end())
            return found->second;
        for (const auto &entry : queue)
            if (entry.first == key)
                return {};
        queue.emplace_back(key, shot);
        wake.notify_one();
        return {};
    }
    Frame request(const Shot &shot) {
        std::lock_guard<std::mutex> hold(mutex);
        check(!failed);
        latest = shot;
        wake.notify_one();
        return current;
    }
};
} // namespace ui
