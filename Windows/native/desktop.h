#pragma once
#include "animation.h"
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
        HMONITOR monitor;
        POINT origin;
        float units, dpi, x, y, width, height;
        double t, size, wheelX, wheelY, progress;
        bool shading, busy, reduced;
        wstring tint, command;
        std::vector<Sample> points;
    };
    struct Result {
        int generation = 0;
        POINT pet{}, yarn{};
        double progress = 0;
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
                         task.y, task.width, task.height, key, task.size, task.command, task.dpi, task.busy,
                         task.reduced ? 0. : task.progress);
            last = task.t;
            Result out;
            out.generation = task.generation;
            out.progress = task.progress;
            out.sleeping = d[3] != 0;
            out.turning = d[4] != 0;
            auto draw = [&](draw::Layer &layer, const double *path) {
                // The pet may still be on the previous screen. Its drawing
                // scale follows its own anchor, independently of the pointer.
                LONG x = LONG(round(path[1] * task.units)), y = LONG(round(path[2] * task.units));
                auto display = task.monitor
                    ? MonitorFromPoint({task.origin.x + x, task.origin.y + y}, MONITOR_DEFAULTTONEAREST)
                    : nullptr;
                float scale = display == task.monitor ? task.dpi : displayScale(display);
                int side = int(ceil(300 * scale));
                layer.resize(side, side);
                painter.paint(layer, path, 0, 0, scale);
                return POINT{x - LONG(round(150 * scale)), y - LONG(round(190 * scale))};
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
    // One stable motion unit per desktop, even when monitor scales differ.
    float units = 1, dpi = 1;
    bool sleeping = false, turning = false;
    int style = -1, color = -1, markerAlpha = 255;
    double activeUntil = 0;
    ui::CursorPresence presence;
    bool reduced = false, fullScreen = false, blocked = false;
    HWND foreground = nullptr;
    POINT previous{};
    double nextCheck = 0, previewUntil = 0;

    static bool fillsDisplay(HWND w, HMONITOR monitor) {
        if (!w || !monitor || !IsWindowVisible(w) || IsIconic(w) ||
            w == GetDesktopWindow() || w == GetShellWindow())
            return false;
        wchar_t name[80]{};
        GetClassNameW(w, name, 80);
        if (!wcscmp(name, L"WorkerW") || !wcscmp(name, L"Progman") ||
            !wcscmp(name, L"Shell_TrayWnd") || !wcscmp(name, L"Shell_SecondaryTrayWnd"))
            return false;
        if (IsZoomed(w) && (GetWindowLongPtr(w, GWL_STYLE) & WS_CAPTION))
            return false;
        RECT r{};
        MONITORINFO info{sizeof(info)};
        if (!GetWindowRect(w, &r) || !GetMonitorInfoW(monitor, &info))
            return false;
        auto &m = info.rcMonitor;
        return ui::fillsMonitor(r.left, r.top, r.right, r.bottom, m.left, m.top, m.right, m.bottom);
    }

    using LayerOrder = std::array<const draw::Layer *, 3>;
    LayerOrder backToFront(const Config &c) const {
        // The preference changes the marker's order within the group only.
        return c.front ? LayerOrder{&body, &ball, &dot} : LayerOrder{&dot, &body, &ball};
    }
    // All three windows remain topmost. Restore their order without activation
    // if another application's floating window splits or covers the group.
    void raise(const Config &c) {
        blocked = false;
        for (auto layer : backToFront(c)) {
            if (layer->visible && !SetWindowPos(layer->hwnd, HWND_TOPMOST, 0, 0, 0, 0,
                                                 SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE))
                blocked = true;
        }
        // A protected surface may remain above all ordinary topmost windows.
        // In that case restore the system scheme instead of leaving a blank cursor.
        if (dot.visible && covered(lastMarker))
            blocked = true;
    }
    template <typename Intersects> bool coveredAbove(HWND top, Intersects intersects) const {
        if (!top)
            return false;
        if (!IsWindowVisible(top))
            return true;
        for (int i = 0; i < 32 && (top = GetWindow(top, GW_HWNDPREV)); i++) {
            if (top == body.hwnd || top == dot.hwnd || top == ball.hwnd || !IsWindowVisible(top))
                continue;
            RECT bounds{};
            if (GetWindowRect(top, &bounds) && intersects(bounds))
                return true;
        }
        return false;
    }
    bool covered(POINT at) const {
        return dot.visible && coveredAbove(dot.hwnd, [&](RECT r) { return PtInRect(&r, at); });
    }
    bool groupCovered(const Config &c) const {
        HWND back = nullptr;
        RECT frames[3]{};
        int count = 0;
        for (auto layer : backToFront(c)) {
            if (!layer->visible)
                continue;
            if (!back)
                back = layer->hwnd;
            if (GetWindowRect(layer->hwnd, &frames[count]))
                count++;
        }
        return coveredAbove(back, [&](RECT r) {
            RECT overlap{};
            for (int i = 0; i < count; i++)
                if (IntersectRect(&overlap, &frames[i], &r))
                    return true;
            return false;
        });
    }
    void scene(const Config &c, POINT pt, double time, bool active) {
        HWND current = GetForegroundWindow();
        if (pt.x != previous.x || pt.y != previous.y || current != foreground)
            presence.activity(time);
        previous = pt;
        if (current != foreground || time >= nextCheck) {
            if (!presence.hidden() && (current != foreground || blocked || groupCovered(c)))
                raise(c);
            foreground = current;
            fullScreen = fillsDisplay(current, monitor);
            BOOL animations = TRUE;
            SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, &animations, 0);
            reduced = !animations;
            nextCheck = time + .25;
        }
        presence.step(time, fullScreen, active || time < previewUntil, reduced);
    }
    void reset() {
        ++generation;
        samples.clear();
        wheelX = wheelY = 0;
        sleeping = turning = false;
    }
    static float displayScale(HMONITOR m) {
        UINT x = 96, y = 96;
        GetDpiForMonitor(m, MDT_EFFECTIVE_DPI, &x, &y);
        return std::clamp(x / 96.f, 1.f, 5.f);
    }
    void screen(POINT pt) {
        HMONITOR m = MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST);
        if (m == monitor)
            return;
        if (!monitor) {
            int left = GetSystemMetrics(SM_XVIRTUALSCREEN), top = GetSystemMetrics(SM_YVIRTUALSCREEN);
            area = {left, top, left + GetSystemMetrics(SM_CXVIRTUALSCREEN),
                   top + GetSystemMetrics(SM_CYVIRTUALSCREEN)};
            units = std::clamp(GetDpiForSystem() / 96.f, 1.f, 5.f);
            reset();
        }
        monitor = m;
        nextCheck = 0;
        dpi = displayScale(m);
        style = -1;
    }
    void move(POINT pt, double time) {
        presence.activity(time);
        activeUntil = time + .5;
        if (monitor && PtInRect(&area, pt)) {
            Sample p{(pt.x - area.left) / units, (pt.y - area.top) / units, time};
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
    bool showInCaptures(bool show) {
        const DWORD mode = show ? WDA_NONE : WDA_EXCLUDEFROMCAPTURE;
        bool applied = true;
        for (HWND window : {body.hwnd, dot.hwnd, ball.hwnd}) {
            // Try every layer even if the system rejects the first one.
            if (!SetWindowDisplayAffinity(window, mode)) {
                DWORD current;
                if (!GetWindowDisplayAffinity(window, &current) || current != mode)
                    applied = false;
            }
        }
        return applied;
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
        sleeping = !out.progress && out.sleeping && now() >= activeUntil;
        turning = out.turning;
        bool first = !body.visible || (out.hasBall && !ball.visible);
        body.show(area.left + out.pet.x, area.top + out.pet.y,
                  int(round(c.opacity * 2.55 * (1 - out.progress))));
        if (out.hasBall)
            ball.show(area.left + out.yarn.x, area.top + out.yarn.y);
        else
            ball.hide();
        if (first)
            raise(c);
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
        if (c.pointer == Arrow || carrying || text || presence.hidden())
            dot.hide();
        else {
            bool paw = c.pointer == Paw;
            int side = int(std::round((paw ? 32 : 16) * dpi));
            float x = pt.x - side * .5f, y = pt.y - side * (paw ? .66f : .5f);
            bool redraw = c.pointer != style || color != c.rgb() || dot.w != side;
            if (redraw) {
                dot.resize(side, side);
                style = c.pointer;
                color = c.rgb();
                auto &g = *dot.canvas;
                g.Clear(Gdiplus::Color(0u));
                g.ResetTransform();
                g.ScaleTransform(dpi, dpi);
                draw::marker(g, style, color, side * .5f / dpi, side * .5f / dpi, paw ? 32.f : 16.f);
                dot.flush();
            }
            int alpha = int(round(255 * presence.marker()));
            bool first = !dot.visible;
            if (first || redraw || alpha != markerAlpha) {
                markerAlpha = alpha;
                dot.show(x, y, alpha);
                lastMarker = pt;
                if (first || redraw)
                    raise(c);
            } else
                moveMarker(pt);
        }
        cursor.set(system || blocked ? 0 : c.everywhere ? 2 : 1);
    }
    bool request(const Config &c, POINT pt, double time, const wstring &command, bool busy) {
        if (working)
            return false;
        working = true;
        std::lock_guard<std::mutex> guard(mutex);
        job = Request{generation,
                      c.pet,
                      monitor,
                      {area.left, area.top},
                      units,
                      dpi,
                      (pt.x - area.left) / units,
                      (pt.y - area.top) / units,
                      (area.right - area.left) / units,
                      (area.bottom - area.top) / units,
                      time,
                      c.size * .01,
                      wheelX,
                      wheelY,
                      presence.progress,
                      c.shading,
                      busy,
                      reduced,
                      c.style(c.pet),
                      command,
                      {}};
        job->points.swap(samples);
        wheelX = wheelY = 0;
        wake.notify_one();
        return true;
    }
};
