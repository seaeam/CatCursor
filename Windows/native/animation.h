#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>

namespace ui {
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

struct SliderDrag {
    float grip = 0;
    static constexpr float radius = 12, start = 649 + radius, travel = 243 - 2 * radius;
    static float center(int value, int minimum) {
        return start + travel * (value - minimum) / (100 - minimum);
    }
    void begin(float x, int value, int minimum) {
        float delta = x - center(value, minimum);
        grip = std::abs(delta) <= radius ? delta : 0;
    }
    int valueAt(float x, int minimum) const {
        float t = std::clamp((x - grip - start) / travel, 0.f, 1.f);
        return minimum + int(std::round(t * (100 - minimum)));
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
