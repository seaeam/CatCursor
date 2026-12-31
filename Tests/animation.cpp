// Portable checks for the Win32 renderer's real timing and interaction math.
#include "../Windows/native/animation.h"
#include <cassert>
#include <iostream>

int main() {
    using namespace ui;
    // A maximized window and a fullscreen window on another display both
    // leave this pointer's normal desktop behaviour alone.
    assert(!fillsMonitor(0, 0, 1920, 1040, 0, 0, 1920, 1080));
    assert(!fillsMonitor(0, 0, 1920, 1079, 0, 0, 1920, 1080));
    assert(!fillsMonitor(-1920, 0, 0, 1080, 0, 0, 1920, 1080));
    assert(fillsMonitor(-1920, 0, 0, 1080, -1920, 0, 0, 1080));
    for (int hz : {30, 60, 120}) {
        CursorPresence state;
        auto tick = [&](double time, bool fullscreen, bool held = false) {
            state.step(time, fullscreen, held, false);
        };
        tick(0, false);
        tick(600, false);
        assert(state.progress == 0 && state.marker() == 1);
        tick(601, true);
        tick(602.999, true);
        assert(state.progress == 0);
        for (int i = 0; i <= hz / 2; i++) {
            auto before = state.progress;
            tick(603. + i / double(hz), true);
            assert(state.progress >= before && state.progress <= 1);
        }
        assert(state.hidden() && state.marker() == 0);
        state.activity(604.);
        assert(!state.hidden() && state.marker() == 1);
        tick(604.15, true);
        assert(state.progress > 0 && state.progress < 1);
        tick(604.5, true);
        assert(state.progress == 0);
        tick(606.2, true);
        auto middle = state.progress;
        state.activity(606.2);
        assert(state.progress == middle && state.marker() == 1);
        tick(606.25, true);
        assert(state.progress < middle && state.progress > 0);
        tick(607., true, true);
        tick(615., true, true);
        assert(state.progress == 0);
        tick(617.6, true);
        assert(state.hidden());
        tick(618., false);
        tick(619., false);
        assert(state.progress == 0);
        tick(700., true);
        state.activity(701.99);
        tick(703.9, true);
        assert(state.progress == 0);
        state.step(704.06, true, false, true);
        assert(std::abs(state.progress - .5) < .001);
        state.step(704.14, true, false, true);
        assert(state.hidden());
        state.step(704.2, false, false, true);
        assert(!state.hidden() && state.marker() == 1);
        state.step(704.35, false, false, true);
        assert(state.progress == 0);
    }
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
    for (auto range : {volumeTrack, opacityTrack, sizeTrack}) {
        SliderDrag slider;
        for (int value = range.minimum; value <= range.maximum; value++) {
            float center = range.center(value);
            for (float delta : {-11.f, 0.f, 11.f}) {
                slider.begin(center + delta, value, range);
                assert(slider.valueAt(center + delta) == value);
                assert(slider.valueAt(2000) == range.maximum);
                assert(slider.valueAt(-2000) == range.minimum);
            }
        }
        slider.begin(range.left, range.maximum, range);
        assert(slider.valueAt(range.left) == range.minimum);
        assert(slider.valueAt(range.left + range.width) == range.maximum);
    }
    assert(mixPixel(0xff0000ff, 0xffff0000, 0) == 0xff0000ff);
    assert(mixPixel(0xff0000ff, 0xffff0000, 256) == 0xffff0000);
    assert(mixPixel(0xff0000ff, 0xffff0000, 128) == 0xff7f007f);
    std::cout << "Windows fullscreen-only idle, reversal, reduced motion, springs, frame pacing, crossfade and slider tracking OK\n";
}
