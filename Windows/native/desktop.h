#pragma once
#include "marker.h"
#include "cursor_dot.h"
#include <shellscalingapi.h>
#include <thread>
#include <condition_variable>
#include <optional>
constexpr UINT petReady = WM_APP + 8;

struct Desktop {
    draw::Layer body, ball, dot;
    struct Sample {
        float x, y;
        double time;
    };
    struct Request {
        int generation, pet;
        float dpi, x, y, width, height;
        double t, size, wheelX, wheelY;
        bool shading, busy;
        wstring tint, command;
        std::vector<Sample> points;
    };
    struct Result {
        int generation = 0;
        POINT pet{}, yarn{};
        bool sleeping = false, turning = false, hasBall = false;
    };
    // At most one model update is in flight. The input thread can still
    // place the click marker immediately, even during a long pose calculation.
    std::thread worker;
    std::mutex mutex;
    std::condition_variable wake;
    std::optional<Request> job;
    Result result;
    std::vector<Sample> samples;
    bool stopping = false, working = false, finished = false;
    int generation = 1;
    double wheelX = 0, wheelY = 0;
    void start(HWND control) {
        worker = std::thread([this, control] {
            HRESULT hr = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
            try {
                loop(control);
            } catch (...) {
                PostMessage(control, failedPanel, 0, 0);
            }
            if (SUCCEEDED(hr))
                CoUninitialize();
        });
    }
    ~Desktop() { stop(); }
    void stop() {
        if (!worker.joinable())
            return;
        {
            std::lock_guard<std::mutex> lock(mutex);
            stopping = true;
        }
        wake.notify_one();
        worker.join();
    }
    void loop(HWND control) {
        Motion vm;
        vm.init();
        draw::Painter painter;
        int lastGeneration = 0;
        double last = 0;
        bool shaded = false;
        wstring tint;
        for (;;) {
            std::unique_lock<std::mutex> guard(mutex);
            wake.wait(guard, [&] { return stopping || job; });
            if (stopping)
                return;
            auto task = std::move(*job);
            job.reset();
            guard.unlock();
            const auto *key = animals[task.pet].key;
            bool reset = task.generation != lastGeneration;
            if (reset || shaded != task.shading || tint != task.tint) {
                vm.call(reset ? 0 : 7, key, task.shading, task.tint);
                lastGeneration = task.generation;
                tint = task.tint;
                shaded = task.shading;
            }
            for (auto pt : task.points)
                vm.call(3, pt.x, pt.y, pt.time * 1000);
            if (task.wheelX || task.wheelY)
                vm.call(4, task.wheelX, task.wheelY, task.t * 1000);
            auto d =
                vm.frame(1, task.t * 1000, reset ? 1. / 60 : std::clamp(task.t - last, .0001, .15), task.x,
                         task.y, task.width, task.height, key, task.size, task.command, task.dpi, task.busy);
            last = task.t;
            Result out;
            out.generation = task.generation;
            out.sleeping = d[3] != 0;
            out.turning = d[4] != 0;
            auto draw = [&](draw::Layer &layer, const double *path) {
                int side = int(ceil(300 * task.dpi));
                layer.resize(side, side);
                painter.paint(layer, path, 0, 0, task.dpi);
                return POINT{LONG(round((path[1] - 150) * task.dpi)),
                             LONG(round((path[2] - 190) * task.dpi))};
            };
            out.pet = draw(body, d);
            auto yarn = vm.frame(2);
            if (yarn[0] > 5) {
                out.hasBall = true;
                out.yarn = draw(ball, yarn);
            }
            guard.lock();
            result = out;
            finished = true;
            guard.unlock();
            PostMessage(control, petReady, 0, 0);
        }
    }
    HMONITOR monitor = nullptr;
    RECT area{};
    float dpi = 1;
    bool sleeping = false, turning = false;
    int style = -1, color = -1;
    double activeUntil = 0;
    void reset() {
        ++generation;
        samples.clear();
        wheelX = wheelY = 0;
        sleeping = turning = false;
    }
    void screen(POINT pt) {
        HMONITOR m = MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST);
        if (m == monitor)
            return;
        monitor = m;
        MONITORINFO info{sizeof(info)};
        check(GetMonitorInfo(m, &info));
        area = info.rcMonitor;
        UINT x = 96, y = 96;
        GetDpiForMonitor(m, MDT_EFFECTIVE_DPI, &x, &y);
        dpi = std::clamp(x / 96.f, 1.f, 5.f);
        reset();
        style = -1;
    }
    void move(POINT pt, double time) {
        activeUntil = time + .5;
        if (monitor && PtInRect(&area, pt)) {
            Sample p{(pt.x - area.left) / dpi, (pt.y - area.top) / dpi, time};
            if (!samples.empty() && samples.back().x == p.x && samples.back().y == p.y)
                return;
            if (samples.size() >= 64)
                samples.erase(samples.begin(), samples.begin() + 32);
            samples.push_back(p);
        }
    }
    void hide() {
        body.hide();
        ball.hide();
        dot.hide();
    }
    bool present(const Config &c) {
        std::unique_lock<std::mutex> guard(mutex);
        if (!finished)
            return false;
        finished = working = false;
        auto out = result;
        guard.unlock();
        if (c.paused || out.generation != generation)
            return false;
        sleeping = out.sleeping && now() >= activeUntil;
        turning = out.turning;
        bool first = !body.visible;
        body.show(area.left + out.pet.x, area.top + out.pet.y, (c.opacity * 255 + 50) / 100);
        if (out.hasBall)
            ball.show(area.left + out.yarn.x, area.top + out.yarn.y);
        else
            ball.hide();
        if (first && dot.visible)
            SetWindowPos(dot.hwnd, c.front ? HWND_TOPMOST : body.hwnd, 0, 0, 0, 0,
                         SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        return true;
    }
    POINT lastMarker{};
    void moveMarker(POINT pt) {
        if (pt.x == lastMarker.x && pt.y == lastMarker.y)
            return;
        int x = int(round(pt.x - dot.w * .5f));
        int y = int(round(pt.y - dot.h * (style == Paw ? .66f : .5f)));
        if (SetWindowPos(dot.hwnd, nullptr, x, y, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOZORDER))
            lastMarker = pt;
    }
    void pointer(const Config &c, POINT pt, bool carrying, CursorDot &cursor) {
        bool system = c.pointer >= Arrow || GetSystemMetrics(SM_REMOTESESSION);
        CURSORINFO info{sizeof(info)};
        bool text = !c.everywhere && GetCursorInfo(&info) && info.hCursor == LoadCursor(nullptr, IDC_IBEAM);
        if (c.pointer == Arrow || carrying || text)
            dot.hide();
        else {
            bool paw = c.pointer == Paw;
            int side = int(std::round((paw ? 32 : 16) * dpi));
            float x = pt.x - side * .5f, y = pt.y - side * (paw ? .66f : .5f);
            if (!dot.visible || c.pointer != style || color != c.rgb() || dot.w != side) {
                dot.resize(side, side);
                style = c.pointer;
                color = c.rgb();
                auto &g = *dot.canvas;
                g.Clear(Gdiplus::Color(0u));
                g.ResetTransform();
                g.ScaleTransform(dpi, dpi);
                draw::marker(g, style, color, side * .5f / dpi, side * .5f / dpi, paw ? 32.f : 16.f);
                dot.flush();
                dot.show(x, y);
                lastMarker = pt;
                SetWindowPos(dot.hwnd, c.front ? HWND_TOPMOST : body.hwnd, 0, 0, 0, 0,
                             SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            } else
                moveMarker(pt);
        }
        cursor.set(system ? 0 : c.everywhere ? 2 : 1);
    }
    bool request(const Config &c, POINT pt, double time, const wstring &command, bool busy) {
        if (working)
            return false;
        working = true;
        std::lock_guard<std::mutex> guard(mutex);
        job = Request{generation,
                      c.pet,
                      dpi,
                      (pt.x - area.left) / dpi,
                      (pt.y - area.top) / dpi,
                      (area.right - area.left) / dpi,
                      (area.bottom - area.top) / dpi,
                      time,
                      c.size * .01,
                      wheelX,
                      wheelY,
                      c.shading,
                      busy,
                      c.tint(),
                      command,
                      {}};
        job->points.swap(samples);
        wheelX = wheelY = 0;
        wake.notify_one();
        return true;
    }
};
