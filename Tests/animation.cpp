// Portable checks for the Win32 renderer's real timing and interaction math.
#include "../Windows/native/animation.h"
#include <cassert>
#include <iostream>

int main() {
    using namespace ui;
    for (int hz : {30, 60, 90, 120}) {
        double dt = 1. / hz;
        for (Curve curve : {press, snap, slide, drawerCurve}) {
            Spring motion, reference;
            for (int i = 0; i < hz / 10; ++i)
                motion.step(1, dt, curve);
            reference.step(1, .1, curve);
            assert(std::abs(motion.x - reference.x) < 1e-6);
            assert(motion.x > 0 && motion.x < 1.1);
            double before = motion.x;
            motion.step(0, 0, curve);
            assert(motion.x == before);
            for (int i = 0; i < hz; ++i)
                motion.step(0, dt, curve);
            assert(motion.x == 0 && motion.v == 0);
            assert(motion.step(1, -1, curve) == 1 && motion.v == 0);
        }
        // Small timer overshoots must not accumulate. A stalled frame skips
        // missed deadlines instead of trying to render a backlog.
        double deadline = 0;
        for (int i = 0; i < 300; i++)
            deadline = nextFrame(deadline, deadline + .0007, dt);
        assert(std::abs(deadline - 300 * dt) < 1e-8);
        assert(nextFrame(1., 2., dt) > 2.);
    }
    for (int minimum : {0, 10}) {
        SliderDrag slider;
        for (int value = minimum; value <= 100; value++) {
            float center = slider.center(value, minimum);
            for (float delta : {-11.f, 0.f, 11.f}) {
                slider.begin(center + delta, value, minimum);
                assert(slider.valueAt(center + delta, minimum) == value);
                assert(slider.valueAt(2000, minimum) == 100);
                assert(slider.valueAt(-2000, minimum) == minimum);
            }
        }
        slider.begin(649, 100, minimum);
        assert(slider.valueAt(649, minimum) == minimum);
        assert(slider.valueAt(892, minimum) == 100);
    }
    assert(mixPixel(0xff0000ff, 0xffff0000, 0) == 0xff0000ff);
    assert(mixPixel(0xff0000ff, 0xffff0000, 256) == 0xffff0000);
    assert(mixPixel(0xff0000ff, 0xffff0000, 128) == 0xff7f007f);
    std::cout << "Windows springs, frame pacing, crossfade and slider tracking OK\n";
}
