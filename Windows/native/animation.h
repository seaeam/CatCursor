#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>

namespace ui {
// The foreground window must occupy this display, including the taskbar area.
inline bool fillsMonitor(long x, long y, long r, long b, long left, long top, long right, long bottom) {
    // The application is per-monitor DPI aware. A one-pixel inset can
    // already be the work area reserved by an auto-hidden taskbar.
    return x == left && y == top && r == right && b == bottom;
}

// Match macOS/CursorPresence.swift. The input thread owns the click marker,
// so it can reappear immediately while the body is still being rendered.
struct CursorPresence {
    double progress = 0, deadline = 0, start = 0, from = 0;
    bool fullscreen = false, exiting = false;
    bool hidden() const { return exiting && progress == 1; }
    double marker() const {
        double k = std::clamp((progress - .42) / .58, 0., 1.);
        return exiting ? 1 - k * k * (3 - 2 * k) : 1;
    }
    void activity(double time) {
        deadline = time + 2;
        if (!exiting)
            return;
        from = progress;
        start = time;
        exiting = false;
    }
    void step(double time, bool full, bool active, bool reduced) {
        if (!full || !fullscreen || active)
            activity(time);
        fullscreen = full;
        if (!exiting && full && time >= deadline) {
            from = progress;
            start = deadline;
            exiting = true;
        }
        double duration = reduced ? .14 : exiting ? .42 : .36;
        double t = std::clamp((time - start) / duration, 0., 1.);
        progress = from + ((exiting ? 1 : 0) - from) * (t * t * (3 - 2 * t));
    }
};

// Keep these aligned with PetMotion and SliderTracking in macOS/Controls.swift.
struct Curve {
    double response, damping;
};
constexpr Curve press{.24, .65}, snap{.32, .70}, slide{.38, .81}, drawerCurve{.47, .84};
struct Spring {
    double x = 0, v = 0;
    double step(double target, double dt, Curve curve) {
        auto [response, damping] = curve;
        if (dt < 0) {
            x = target;
            v = 0;
            return x;
        }
        double omega = 6.28318530718 / response, k = omega * damping, f = omega * sqrt(1 - damping * damping);
        double d = x - target, s = sin(f * dt) / f, c = cos(f * dt), decay = exp(-k * dt);
        x = target + decay * (d * c + (v + k * d) * s);
        v = decay * (v * c - (k * v + omega * omega * d) * s);
        if (std::abs(x - target) < .0005 && std::abs(v) < .01) {
            x = target;
            v = 0;
        }
        return x;
    }
};

// Schedule from the previous target, not the (usually slightly late) wakeup.
inline double nextFrame(double target, double time, double interval) {
    return target + interval > time ? target + interval : time + interval;
}

struct SliderRange {
    int minimum, maximum;
    float left, width;
    static constexpr float radius = 12;
    float center(int value) const {
        return left + radius + (width - 2 * radius) * (value - minimum) / (maximum - minimum);
    }
};
constexpr SliderRange volumeTrack{0, 100, 649, 243}, opacityTrack{10, 100, 649, 243},
                      sizeTrack{55, 116, 670, 181};

struct SliderDrag {
    float grip = 0;
    SliderRange range = volumeTrack;
    void begin(float x, int value, SliderRange track) {
        range = track;
        float delta = x - range.center(value);
        grip = std::abs(delta) <= range.radius ? delta : 0;
    }
    int valueAt(float x) const {
        float t = (x - grip - range.left - range.radius) / (range.width - 2 * range.radius);
        return range.minimum + int(std::round(std::clamp(t, 0.f, 1.f) * (range.maximum - range.minimum)));
    }
};

// Both settings layers are opaque. Interpolate red and blue together.
inline uint32_t mixPixel(uint32_t a, uint32_t b, unsigned weight) {
    constexpr unsigned rb = 0xff00ff, g = 0xff00;
    unsigned old = 256 - weight;
    return 0xff000000u | ((((a & rb) * old + (b & rb) * weight) >> 8) & rb) |
           ((((a & g) * old + (b & g) * weight) >> 8) & g);
}
} // namespace ui
