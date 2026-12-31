#pragma once
#include "window.h"
#include "desktop.h"
#include <numeric>
#include <iomanip>

// Exercise the actual embedded VM and renderer without registering shortcuts,
// replacing cursors, playing sounds or writing to the user's preferences.
namespace test {
struct Timer {
    HANDLE handle = CreateWaitableTimerEx(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION,
                                          TIMER_ALL_ACCESS);
    Timer() {
        if (!handle)
            handle = CreateWaitableTimer(nullptr, FALSE, nullptr);
        check(handle != nullptr);
    }
    ~Timer() { CloseHandle(handle); }
    void wait(double remaining, bool messages = false) {
        if (remaining <= 0)
            return;
        LARGE_INTEGER due;
        due.QuadPart = -std::max(1LL, (long long)ceil(remaining * 1e7));
        check(SetWaitableTimer(handle, &due, 0, nullptr, nullptr, FALSE) != FALSE);
        if (messages)
            MsgWaitForMultipleObjects(1, &handle, FALSE, 30, QS_POSTMESSAGE);
        else
            WaitForSingleObject(handle, 100);
    }
};
struct Timing {
    std::vector<double> ms;
    void add(double start) { ms.push_back((now() - start) * 1000); }
    void report(std::ostream &log, const char *label) {
        std::sort(ms.begin(), ms.end());
        log << label << " samples=" << ms.size() << " median=" << ms[ms.size() / 2]
            << " p95=" << ms[ms.size() * 95 / 100] << " max=" << ms.back()
            << " over16=" << std::count_if(ms.begin(), ms.end(), [](double v) { return v > 16.67; })
            << " over33=" << std::count_if(ms.begin(), ms.end(), [](double v) { return v > 33.34; })
            << std::endl;
    }
};
// Drive the same worker and UI composition path used by the interactive
// window. Report time on the input thread separately from delivered poses.
inline void interactive(std::ostream &log) {
    ui::Window v;
    auto start = now();
    v.init(true);
    v.layout(953, 640);
    v.cfg.zh = false;
    double last = 0, first = 0;
    Timing gaze, panels, delivered;
    unsigned previous = 0;
    int frames = 0;
    Timer timer;
    for (int i = 0; i < 340; i++) {
        double a = now();
        switch (i) {
        case 140:
            v.open(ui::Pets);
            break;
        case 163:
            v.activate(ui::Group + 4);
            break;
        case 185:
            v.activate(ui::Pet + 10);
            break;
        case 210:
            v.open(ui::States);
            break;
        case 239:
            v.open(ui::Settings);
            break;
        case 260:
            v.activate(ui::Tab + 2);
            break;
        case 276:
            v.activate(ui::Sounds);
            break;
        case 296:
            v.pressed = ui::Volume;
            break;
        case 313:
            v.pressed = 0;
            v.open(ui::None);
            break;
        }
        if (v.pressed == ui::Volume)
            v.drag(650.f + (i - 296) * 14);
        v.render(a, {float(500 + 230 * cos(a * 4)), float(310 + 180 * sin(a * 4))});
        double end = now();
        if (i >= 140)
            panels.add(a);
        else if (i >= 50)
            gaze.add(a);
        if (v.presented && previous != v.presented) {
            if (!first)
                first = end;
            else if (i > 50)
                delivered.ms.push_back((end - last) * 1000);
            previous = v.presented;
            last = end;
            frames++;
        }
        if (i == 0)
            log << "interactive_first_ui_ms=" << (end - start) * 1000 << std::endl;
        timer.wait(1. / 60 - (now() - a));
    }
    check(!delivered.ms.empty() && v.cfg.pet == 10 && v.cfg.volume >= 90 && !v.cfg.sounds);
    log << "interactive_first_pet_ms=" << (first - start) * 1000 << " distinct_poses=" << frames << std::endl;
    gaze.report(log, "ui_gaze");
    panels.report(log, "ui_switch_drag");
    delivered.report(log, "new_pose_interval");
}
// Measure simultaneous settings + desktop delivery including layered updates.
// The test windows are off the virtual desktop and cannot receive input.
inline void combined(std::ostream &log, HINSTANCE instance, bool threaded = false) {
    ui::Window v;
    v.create(instance);
    if (!threaded)
        v.init(true);
    v.cfg.zh = false;
    Desktop desktop;
    Config cfg;
    for (auto layer : {&desktop.body, &desktop.ball}) {
        layer->hwnd =
            CreateWindowEx(WS_EX_NOACTIVATE | WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOOLWINDOW, L"STATIC",
                           L"", WS_POPUP, 0, 0, 1, 1, nullptr, nullptr, instance, nullptr);
        check(layer->hwnd != nullptr);
    }
    int left = GetSystemMetrics(SM_XVIRTUALSCREEN) - 3200;
    desktop.area = {left, -3000, left + 1600, -2100};
    desktop.start(v.hwnd);
    Timing submit, intervals, settings;
    Timer timer;
    double start = now(), last = 0, nextUi = 0, nextDesktop = 0;
    auto change = [](ui::Window &panel, double t, int &phase) {
        if (int(t) != phase) {
            phase = int(t);
            switch (phase) {
            case 1:
                panel.open(ui::Pets);
                break;
            case 2:
                panel.activate(ui::Group + 4);
                break;
            case 3:
                panel.activate(ui::Pet + 10);
                break;
            case 4:
                panel.open(ui::States);
                break;
            case 5:
                panel.open(ui::Settings);
                panel.activate(ui::Tab + 2);
                break;
            case 6:
                panel.open(ui::None);
                break;
            }
        }
    };
    auto pointer = [left](double t) {
        return POINT{LONG(left + 680 + 320 * cos(t * 3)), LONG(-2600 + 240 * sin(t * 3))};
    };
    auto drawPanel = [left, &settings](ui::Window &panel, POINT p, double t) {
        double a = now();
        panel.render(t, {float(p.x - left - 100), float(p.y + 3000)});
        if (t > 1)
            settings.add(a);
    };
    // Keep the original single-loop stress test comparable. The separate
    // run mirrors App::init: only the desktop thread presents the layers.
    std::future<void> panelTask;
    if (threaded) {
        nextUi = 7;
        panelTask = std::async(std::launch::async, [&, w = v.frame.w, h = v.frame.h] {
            struct Apartment {
                Apartment() { check(SUCCEEDED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))); }
                ~Apartment() { CoUninitialize(); }
            } apartment;
            Timer wake;
            ui::Window panel;
            panel.init(true);
            panel.layout(w, h);
            panel.cfg.zh = false;
            int phase = -1;
            double deadline = 0;
            for (;;) {
                double t = now() - start;
                if (t >= 7)
                    break;
                change(panel, t, phase);
                drawPanel(panel, pointer(t), t);
                deadline = ui::nextFrame(deadline, t, 1. / 60);
                wake.wait(deadline - (now() - start));
            }
        });
    }
    int phase = -1;
    for (;;) {
        MSG msg;
        while (PeekMessage(&msg, v.hwnd, failedPanel, petReady, PM_REMOVE)) {
            check(msg.message != failedPanel);
            if (desktop.present(cfg)) {
                double time = now() - start;
                if (last > 1.)
                    intervals.ms.push_back((time - last) * 1000);
                last = time;
            }
        }
        double t = now() - start;
        if (t >= 7)
            break;
        if (!threaded)
            change(v, t, phase);
        if (t >= 3 && cfg.pet != 10) {
            cfg.pet = 10;
            desktop.reset();
        }
        POINT p = pointer(t);
        if (t >= nextDesktop && !desktop.working) {
            double a = now();
            desktop.request(cfg, p, t, int(t) == 1 ? L"drag" : int(t) == 2 ? L"drop" : L"", false);
            if (t > 1)
                submit.add(a);
            nextDesktop = threaded ? ui::nextFrame(nextDesktop, t, 1. / 120) : t + 1. / 120;
        }
        if (t >= nextUi) {
            drawPanel(v, p, t);
            nextUi = t + 1. / 60;
        }
        double remaining = std::min(nextUi, desktop.working ? nextUi : nextDesktop) - (now() - start);
        timer.wait(remaining, true);
    }
    if (threaded)
        panelTask.get();
    desktop.stop();
    for (HWND hwnd : {desktop.body.hwnd, desktop.ball.hwnd, v.hwnd})
        DestroyWindow(hwnd);
    check(!submit.ms.empty() && !intervals.ms.empty() && !settings.ms.empty());
    log << (threaded ? "Separate panel thread, " : "Shared message loop, ")
        << "Concurrent load, offscreen Windows layers, after one second warmup" << std::endl;
    submit.report(log, "submit");
    settings.report(log, "compose_ui");
    intervals.report(log, "desktop_interval");
}
// Same trajectory and clip phases as macOS/Tests.swift, at 100% Windows DPI.
// Include the controller, JSRT bridge and native painting, without presenting.
inline void benchmarkPets() {
    std::ofstream log("benchmark-pets.txt");
    std::ofstream stages("benchmark-stages.tsv");
    check(log.good() && stages.good());
    stages << std::fixed << std::setprecision(6)
           << "pet\tmode\tframe\tmodel_ms\tbuffer_ms\tpaint_ms\ttotal_ms\n";
    log << std::fixed << std::setprecision(3)
        << "pet\tmode\tsamples\tp50_ms\tp95_ms\tmax_ms\tover_120hz\tover_60hz\n";
    Motion vm;
    vm.init();
    draw::Painter painter;
    draw::Surface body, ball;
    body.resize(300, 300);
    ball.resize(300, 300);
    constexpr double dt = 1. / 120;
    for (const auto &pet : animals) {
        struct Sample {
            double model, buffer, paint, total;
        };
        std::vector<Sample> samples;
        samples.reserve(220);
        auto report = [&](const std::string &mode, Timing &times) {
            auto &ms = times.ms;
            // Retain the unsorted, measured frames only. Writing after each
            // series keeps file I/O outside the timed interval.
            if (mode != "all_clips") {
                for (size_t j = 0; j < ms.size(); ++j) {
                    const auto &s = samples[samples.size() - ms.size() + j];
                    stages << ascii(pet.key) << '\t' << mode << '\t' << j << '\t' << s.model << '\t'
                           << s.buffer << '\t' << s.paint << '\t' << s.total << '\n';
                }
                samples.clear();
            }
            std::sort(ms.begin(), ms.end());
            auto over = [&](int hz) { return ms.end() - std::upper_bound(ms.begin(), ms.end(), 1000. / hz); };
            log << ascii(pet.key) << '\t' << mode << '\t' << ms.size() << '\t' << ms[ms.size() / 2] << '\t'
                << ms[ms.size() * 95 / 100] << '\t' << ms.back() << '\t' << over(120) << '\t' << over(60)
                << '\n';
        };
        auto frame = [&](double ms, double x, double y, const wstring &command) {
            double start = now();
            vm.call(3, x, y, ms);
            auto result = vm.call(1, ms, dt, x, y, 1600, 900, pet.key, .95, command, 1, 0);
            double generated = now();
            auto d = vm.commands(result);
            check(d[0] > 5);
            double obtained = now();
            painter.paint(body, d, 0, 0, 1);
            double painted = now();
            auto yarn = vm.frame(2);
            check((yarn[0] > 5) == (command == L"drag"));
            double fetched = now();
            if (yarn[0] > 5)
                painter.paint(ball, yarn, 0, 0, 1);
            double end = now();
            samples.push_back({(generated - start) * 1000,
                               ((obtained - generated) + (fetched - painted)) * 1000,
                               ((painted - obtained) + (end - fetched)) * 1000, (end - start) * 1000});
            return samples.back().total;
        };
        for (const wstring command : {L"", L"drag"}) {
            vm.call(0, pet.key, true, L"");
            Timing times;
            for (int i = 0; i < 220; ++i) {
                double t = i * dt;
                double elapsed = frame(1000 * t, 800 + 135 * sin(t * 4), 450 + 36 * cos(t * 2), command);
                if (i >= 60)
                    times.ms.push_back(elapsed);
            }
            report(command.empty() ? "follow" : "drag_yarn", times);
        }
        Timing all;
        for (const auto &clip : clips) {
            vm.call(0, pet.key, true, L"");
            double duration = 1000 * clip.duration;
            double step = duration / (clip.loop ? clip.frames : clip.frames - 1);
            frame(0, 900, 450, wstring(L"preview:") + clip.key);
            Timing times;
            for (int i = 0; i < clip.frames; ++i)
                times.ms.push_back(frame(std::min(step * i, duration - .000001), 900, 450, L""));
            report(ascii(clip.key), times);
            all.ms.insert(all.ms.end(), times.ms.begin(), times.ms.end());
        }
        report("all_clips", all);
        log.flush();
        check(log.good() && stages.good());
    }
}
inline void benchmark(HINSTANCE instance) {
    std::ofstream log("benchmark.txt");
    log << std::fixed << std::setprecision(2)
        << "CPU render time in milliseconds, excludes window composition and frame pacing\n";
    combined(log, instance);
    interactive(log);
    ui::Window v;
    double start = now();
    v.init();
    v.layout(953, 640);
    v.cfg.zh = false;
    v.render(0, {});
    log << "open_first_frame=" << (now() - start) * 1000 << std::endl;
    auto &m = v.vm;
    draw::Surface body, ball;
    body.resize(300, 300);
    ball.resize(300, 300);
    for (int mode = 0; mode < 3; mode++) {
        Timing motion, render, all;
        auto key = animals[mode == 2 ? 10 : 0].key;
        m.call(0, key, true, L"");
        for (int i = 0; i < 220; i++) {
            double a = now(), t = i / 120.;
            auto d = m.frame(1, t * 1000, 1. / 120, 600 + 275 * sin(t * 4), 450 + 155 * cos(t * 5), 1600, 900,
                             key, .95, mode == 1 && i > 5 ? L"drag" : L"", 1, 0);
            double b = now();
            v.painter.paint(body, d, 0, 0, 1);
            auto yarn = m.frame(2);
            if (yarn[0] > 5)
                v.painter.paint(ball, yarn, 0, 0, 1);
            if (i >= 60) {
                motion.ms.push_back((b - a) * 1000);
                render.add(b);
                all.add(a);
            }
        }
        motion.report(log, "  model");
        render.report(log, "  paint");
        all.report(log, mode == 0 ? "follow" : mode == 1 ? "drag_yarn" : "red_panda");
    }
    for (int mode = 0; mode < 2; mode++) {
        Timing t;
        for (int i = 0; i < 140; i++) {
            double a = now(), time = 1 + (i + mode * 140) / 60.;
            if (mode)
                switch (i) {
                case 0:
                    v.open(ui::Pets);
                    break;
                case 25:
                    v.activate(ui::Group + 4);
                    break;
                case 40:
                    v.activate(ui::Pet + 10);
                    break;
                case 56:
                    v.open(ui::States);
                    break;
                case 76:
                    v.open(ui::Settings);
                    break;
                case 90:
                    v.activate(ui::Tab + 2);
                    break;
                case 106:
                    v.activate(ui::Sounds);
                    break;
                case 120:
                    v.open(ui::None);
                    break;
                }
            v.render(time, {float(400 + 310 * sin(time * 3)), float(310 + 180 * cos(time * 3))});
            t.add(a);
        }
        t.report(log, mode ? "settings_switch" : "settings_gaze");
    }
}
inline void screenshots(ui::Window &v) {
    std::filesystem::create_directories(L"windows-settings");
    v.snapshot = true;
    v.layout(1906, 1280);
    for (bool zh : {false, true}) {
        auto render = [&](const wchar_t *name, int id, int pet, int tab = 0) {
            v.cfg = Config{};
            v.cfg.zh = zh;
            v.cfg.pet = pet;
            if (wstring(name) == L"stripes") {
                v.cfg.colors[pet] = L"#987253";
                v.cfg.stripes[pet] = L"auto";
            }
            if (id == ui::Settings && tab == 0) {
                v.cfg.pointer = Paw;
                v.cfg.front = true;
                v.cfg.everywhere = false;
            }
            v.invalidate();
            v.drawer = 0;
            v.open(id);
            v.tab = tab;
            v.render(0, {});
            v.frame.save(wstring(L"windows-settings/") + (zh ? L"zh-" : L"en-") + name + L".png");
        };
        render(L"home", 0, 0);
        render(L"wild", ui::Pets, 10);
        render(L"cats", ui::Pets, 0);
        render(L"stripes", ui::Pets, 0);
        render(L"dog", ui::Pets, 2);
        for (auto key : {L"japaneseBobtail", L"borderCollie", L"axolotl", L"tiger"})
            render(key, ui::Pets, petIndex(key));
        render(L"cursor", ui::Settings, 0);
        render(L"actions", ui::Settings, 0, 1);
        render(L"general", ui::Settings, 1, 2);
        v.phase = ui::SettingsView::Phase::Available;
        v.package.tag = L"1.2.3";
        v.invalidate();
        v.wheel(180);
        v.render(0, {});
        v.frame.save(wstring(L"windows-settings/") + (zh ? L"zh-" : L"en-") + L"updates.png");
        v.phase = ui::SettingsView::Phase::Idle;
        render(L"states", ui::States, 0);
    }
}
inline void CALLBACK cancelTestDialog(HWND owner, UINT, UINT_PTR, DWORD) {
    HWND dialog = GetLastActivePopup(owner);
    if (dialog != owner && GetWindow(dialog, GW_OWNER) == owner)
        PostMessage(dialog, WM_COMMAND, IDCANCEL, 0);
}
inline void selfTest(ui::Window &v, HINSTANCE instance) {
    std::ofstream log("self-test.txt");
    auto require = [](bool ok, const char *error) {
        if (!ok)
            throw std::runtime_error(error);
    };
    draw::Surface sprite;
    sprite.resize(360, 320);
    Config cfg;
    std::stringstream legacy("orange\n78\n1\n");
    cfg.read(legacy);
    require(cfg.pet == 1 && cfg.size == 95 && cfg.yarn, "legacy preferences");
    require(!cfg.captures, "legacy preferences without a capture choice must hide the pet");
    require(cfg.checkUpdates && !cfg.installUpdates, "update defaults");
    {
        std::stringstream oldFile("orange 95 1 1 0 1 0 1 1 1 1 0 1 1 100 65 1 0 "
                                  "#102030 #203040 - - - - - - - - - #51F54D 0 0 1600000000");
        Config old;
        old.read(oldFile);
        require(old.colors[11] == L"#51F54D" && !old.checkUpdates && old.nextUpdateCheck == 1600000000,
                "update flags immediately after legacy colours");
        for (auto &animal : animals) {
            old.pet = petIndex(animal.key);
            old.colors[old.pet] = L"#19A84C";
            auto preset = old.preset();
            std::stringstream file;
            old.write(file);
            Config restored;
            restored.read(file);
            require(restored.preset() == preset && restored.colors == old.colors &&
                        !restored.checkUpdates && restored.nextUpdateCheck == old.nextUpdateCheck,
                    "per-pet settings");
            Config imported;
            require(imported.importPet(v.vm, wide(preset.data(), int(preset.size()))) &&
                        imported.preset() == preset, "per-pet import");
        }
    }
    cfg.installUpdates = true;
    cfg.nextUpdateCheck = 1800000000;
    cfg.colors[1] = L"#F4C084";
    cfg.opacity = 61;
    cfg.size = 78;
    cfg.stripes[1] = L"#59301D";
    Config other;
    auto json = cfg.preset();
    require(other.importPet(v.vm, wide(json.data(), int(json.size()))) && other.preset() == json,
            "preset round-trip");
    require(!other.importPet(v.vm, L"{}") && !other.importPet(v.vm, L"not JSON"), "preset validation");
    std::stringstream saved;
    cfg.write(saved);
    other.read(saved);
    require(other.preset() == json && other.style(1) == L"#F4C084|#59301D", "settings round-trip");
    require(other.installUpdates && other.nextUpdateCheck == cfg.nextUpdateCheck, "update persistence");
    require(std::async(std::launch::async, [] {
        const auto &version = updates::current();
        auto json = L"{\"draft\":false,\"prerelease\":false,\"tag_name\":\"v" + version + L"\"}";
        return !version.empty() && updates::Package::select(json, version).tag.empty();
    }).get(), "embedded release parser and executable version");
    log << "Preferences and presets passed" << std::endl;
    ui::IdleLoop idle;
    ui::Shot still{0, 3, 1, true, L"", .75};
    still.settled = true;
    auto original = idle.sample(v.vm, still);
    std::vector<double> expected(original, original + size_t(original[0]));
    auto repeat = idle.sample(v.vm, still);
    require(repeat != original && std::equal(expected.begin(), expected.end(), repeat), "idle pose cache");
    still.hx = .5;
    still.tracking = true;
    auto turned = idle.sample(v.vm, still);
    require(turned[0] != expected[0] || !std::equal(expected.begin(), expected.end(), turned), "cached gaze");
    log << "Idle cache and gaze invalidation passed" << std::endl;
    // The JS-only parity suite cannot exercise JSRT's native callbacks.
    // Compare the actual command streams, including packed lighting samples.
    auto accelerate = [&](bool on) {
        double active = 0;
        jsrt::verify(jsrt::JsNumberToDouble(v.vm.call(8, int(on)), &active));
        require(active == int(on), "motion kernels unavailable");
    };
    for (const auto &animal : animals) {
        for (int detail : {1, 2, 4}) {
            auto sample = [&] {
                return v.vm.frame(5, animal.key, detail == 4 ? L"spinFall" : L"walk", .67, 0, detail != 2,
                                  L"", 1, 0, 0, 0, 0, 0, detail);
            };
            accelerate(false);
            const double *reference = sample();
            std::vector<double> original(reference, reference + size_t(reference[0]));
            accelerate(true);
            const double *actual = sample();
            for (size_t i = 0; i < original.size(); ++i) {
                if (original[i] == actual[i])
                    continue;
                log << ascii(animal.key) << " detail " << detail << " at " << i << " of " << original.size()
                    << ": " << std::setprecision(17) << original[i] << " vs " << actual[i] << std::endl;
                require(false, "native motion command mismatch");
            }
        }
    }
    log << "Native and JS motion commands agree at 1x, 2x and 4x" << std::endl;
    // The rig fills a contour, saves the state, then reuses it as a clip.
    // An identity translation forces a fresh rasterization for comparison.
    std::vector<double> contour{0, 0, 0, 0, 0, 7, 18, 11.25, 12.5, 80.5, 80.5,
                                16, 0, 0xff0000, 1, 1, 15, 0, 7, 18, 0, 0, 120, 120, 16, 0, 0xff, 1, 2};
    contour[0] = double(contour.size());
    v.painter.paint(sprite, contour.data(), 0, 0, 1);
    std::vector<BYTE> clipped(sprite.pixels, sprite.pixels + 4 * sprite.w * sprite.h);
    contour.insert(contour.begin() + 16, {3, 0, 0});
    contour[0] = double(contour.size());
    v.painter.paint(sprite, contour.data(), 0, 0, 1);
    require(std::equal(clipped.begin(), clipped.end(), sprite.pixels), "clip coverage reuse");
    // Count visible iris pixels in the final BGRA preview, after the lids and highlights.
    for (bool shaded : {false, true}) {
        for (double phase : {.285, .30, .315}) {
            ui::Shot blink{petIndex(L"japaneseBobtail"), 0, 2, shaded, L"", phase, 0};
            blink.draw(v.vm, v.painter, sprite);
            for (int iris : {0x91CCAA, 0xEEB250}) {
                int visible = 0;
                for (int i = 0; i < sprite.w * sprite.h; ++i) {
                    const auto *p = sprite.pixels + 4 * i;
                    if (p[3] == 255 && ((p[2] << 16) | (p[1] << 8) | p[0]) == iris)
                        ++visible;
                }
                require(phase == .30 ? visible == 0 : visible >= 3, "Japanese Bobtail blink iris");
            }
        }
    }
    log << "Japanese Bobtail blink colours passed" << std::endl;
    for (auto &a : animals) {
        int count = 0;
        for (auto &clip : clips) {
            for (bool shading : {true, false}) {
                ui::Shot shot{int(&a - animals), int(&clip - clips), 1, shading, L"", .46};
                shot.draw(v.vm, v.painter, sprite);
                int opaque = 0;
                for (int i = 0; i < sprite.w * sprite.h; i++)
                    if (sprite.pixels[4 * i + 3] >= 220)
                        opaque++;
                require(opaque > 300, "empty sprite");
                auto clear = [&](int x, int y) { return sprite.pixels[4 * (y * sprite.w + x) + 3] == 0; };
                for (int i = 0; i < sprite.w; ++i)
                    require(clear(i, 0) && clear(i, sprite.h - 1), "cropped preview at top or bottom");
                for (int i = 0; i < sprite.h; ++i)
                    require(clear(0, i) && clear(sprite.w - 1, i), "cropped preview at left or right");
                ++count;
            }
        }
        log << ascii(a.key) << " " << count << " frames passed" << std::endl;
    }
    auto &m = v.vm;
    m.call(0, L"black", 1, L"");
    bool ball = false;
    for (int i = 0; i < 200; i++) {
        double t = i * 16.;
        if (i == 10)
            m.call(4, 0, 120, t);
        m.call(3, 400 + i, 400, t);
        auto d = m.frame(1, t, .016, 400 + i, 400, 1200, 800, L"black", .95,
                         i == 4              ? L"left"
                         : i >= 40 && i < 90 ? L"drag"
                         : i == 90           ? L"drop"
                                             : L"",
                         1, i >= 170);
        v.painter.paint(sprite, d, 0, 0, 1);
        auto yarn = m.frame(2);
        if (yarn[0] > 5) {
            ball = true;
            v.painter.paint(sprite, yarn, 0, 0, 1);
        }
    }
    require(ball && m.frame(2)[0] == 5, "yarn release");
    log << "Pointer, wheel, yarn, loading passed" << std::endl;
    v.create(instance);
    v.snapshot = true;
    v.layout(953, 640);
    auto click = [&](int x, int y) {
        SendMessage(v.hwnd, WM_LBUTTONDOWN, MK_LBUTTON, MAKELPARAM(x, y));
        SendMessage(v.hwnd, WM_LBUTTONUP, 0, MAKELPARAM(x, y));
        v.render(0, {});
    };
    const auto style = GetWindowLongPtr(v.hwnd, GWL_STYLE);
    require((style & WS_OVERLAPPEDWINDOW) == WS_OVERLAPPEDWINDOW, "window buttons");
    v.render(0, {});
    click(837, 41);
    require(!v.cfg.captures && v.find({870, 423}) == ui::Captures, "screenshot setting and default");
    for (bool show : {true, false}) {
        click(870, 423);
        require(v.cfg.captures == show, "screenshot switch");
        std::stringstream settings;
        v.cfg.write(settings);
        Config restored;
        restored.read(settings);
        require(restored.captures == show, "screenshot preference persistence");
    }
    log << "Screenshot switch, default and persistence passed" << std::endl;
    click(860, 181);
    require(v.drawer == ui::Settings && v.tab == 2, "navigation");
    require(v.find({850, 525}) == ui::UpdateNow, "check for updates");
    v.wheel(180);
    v.render(0, {});
    click(870, 474);
    require(v.cfg.installUpdates && v.cfg.checkUpdates, "automatic install");
    click(870, 410);
    require(!v.cfg.installUpdates && !v.cfg.checkUpdates, "disable automatic checks");
    click(870, 410);
    require(v.cfg.checkUpdates && !v.cfg.installUpdates, "manual install");
    log << "Update settings and embedded release parser passed" << std::endl;
    v.activate(ui::Tab);
    v.activate(ui::Pointer + Paw);
    v.render(0, {});
    v.wheel(500);
    v.render(0, {});
    auto hasKeep = [&] {
        return std::any_of(v.hits.begin(), v.hits.end(), [](auto h) { return h.id == ui::Keep; });
    };
    require(!hasKeep(), "paw cannot be combined with system cursor");
    v.activate(ui::Pointer + Dot);
    v.render(0, {});
    v.wheel(500);
    v.render(0, {});
    require(hasKeep(), "keep system pointer option missing");
    v.activate(ui::Tab + 2);
    v.render(0, {});
    RECT before{}, after{};
    GetWindowRect(v.hwnd, &before);
    int grab = int(ui::volumeTrack.center(v.cfg.volume)) + 9;
    SendMessage(v.hwnd, WM_LBUTTONDOWN, MK_LBUTTON, MAKELPARAM(grab, 323));
    require(v.cfg.volume == 60, "edge grab must not move slider");
    SendMessage(v.hwnd, WM_MOUSEMOVE, MK_LBUTTON, MAKELPARAM(649, 325));
    require(v.cfg.volume == 0, "volume drag");
    SendMessage(v.hwnd, WM_LBUTTONUP, 0, MAKELPARAM(947, 330));
    GetWindowRect(v.hwnd, &after);
    require(v.cfg.volume == 100 && EqualRect(&before, &after), "slider moved window");
    // Exercise actual animation frames rather than only snapshot endpoints.
    v.snapshot = v.reduced = false;
    double clock = 1;
    auto advance = [&] { v.render(clock += 1. / 120, {}); };
    v.activate(ui::Sounds);
    advance();
    require(v.controlsDirty && !v.dirty && v.springs[ui::Sounds].x > 0 && v.springs[ui::Sounds].x < 1,
            "switch must animate without repainting the whole window");
    v.activate(ui::Sounds);
    for (int i = 0; i < 90; ++i)
        advance();
    require(!v.controlsDirty && v.springs[ui::Sounds].x == 1, "switch reversal");
    v.activate(ui::Tab + 1);
    advance();
    require(v.transitionTop && v.incoming.x > 0 && v.incoming.x < 1, "tab transition");
    v.activate(ui::Tab + 2);
    for (int i = 0; i < 90; ++i)
        advance();
    require(!v.transitionTop && v.find({859, 252}) == ui::Sounds, "tab reversal and hit testing");
    v.reduced = true;
    v.activate(ui::Tab);
    advance();
    require(!v.transitionTop && !v.controlsDirty, "reduced motion");
    v.snapshot = true;
    v.activate(ui::Tab + 2);
    advance();
    click(859, 252);
    require(!v.cfg.sounds, "toggle");
    click(900, 40);
    auto selectControl = [&](int id) {
        auto it = std::find_if(v.hits.begin(), v.hits.end(), [id](auto &h) { return h.id == id; });
        require(it != v.hits.end(), "control is missing");
        auto r = it->rect;
        click(int(r.X + r.Width / 2), int(r.Y + r.Height / 2));
    };
    v.activate(ui::Group);
    v.activate(ui::Pet);
    v.render(0, {});
    selectControl(ui::Fur + 5);
    selectControl(ui::Stripes);
    require(v.cfg.style(0) == L"#987253|auto", "fur and stripes");
    if (GetEnvironmentVariableW(L"CAT_TEST_COLOR_PANEL", nullptr, 0)) {
        // Optional integration check for an interactive Windows session. The
        // common dialog pumps its own messages while the owner is disabled.
        SetWindowPos(v.hwnd, nullptr, -4000, -4000, 0, 0, SWP_NOZORDER | SWP_NOSIZE | SWP_NOACTIVATE);
        ShowWindow(v.hwnd, SW_SHOWNOACTIVATE);
        for (int id : {ui::Custom, ui::CustomStripe}) {
            v.reduced = false;
            v.dirty = true;
            v.render(now(), {});
            const auto start = v.lastTick;
            const auto before = v.cfg.preset();
            require(SetTimer(v.hwnd, 502, 350, cancelTestDialog) != 0, "picker test timer");
            v.activate(id);
            KillTimer(v.hwnd, 502);
            require(v.lastTick > start + .05 && v.top.valid && v.strip.valid &&
                        v.cfg.preset() == before, "frozen or invalidated on colour dialog cancel");
        }
        ShowWindow(v.hwnd, SW_HIDE);
        v.layout(953, 640);
        v.render(0, {});
        log << "Native fur and stripe dialogs kept the preview moving and cancelled cleanly" << std::endl;
    }
    selectControl(ui::Stripes);
    selectControl(ui::Fur);
    require(v.cfg.tint().empty() && v.cfg.stripeMode() == L"off", "restore original fur");
    v.activate(ui::Group + 1);
    v.activate(ui::Pet + 2);
    v.render(0, {});
    selectControl(ui::Fur + 2);
    require(v.cfg.tint() == L"#2D2928", "dog colour");
    selectControl(ui::PetSize);
    require(v.cfg.size == 85 || v.cfg.size == 86, "continuous pet size");
    v.focus = ui::PetSize;
    v.key(VK_RIGHT);
    require(v.cfg.size == 86 || v.cfg.size == 87, "size key");
    v.activate(ui::Tile + 4);
    const double rest = v.started;
    v.render(rest + .1, {120, 180});
    v.render(rest + .6, {120, 180});
    require(v.playing == 6, "rest ended without pointer movement");
    v.render(rest + .7, {121, 180});
    require(v.playing == 7 && v.wakingFromSleep, "rest did not wake on pointer movement");
    v.render(rest + 4, {});
    require(v.playing < 0, "wake preview did not finish");
    log << "Fur swatches, stripes, size and keyboard passed" << std::endl;
    click(885, 181);
    click(771, 267);
    require(v.cfg.pet == 10, "choose panda");
    for (int family = 0; family < int(std::size(families)); ++family) {
        v.activate(ui::Group + family);
        v.render(0, {});
        if (std::count_if(std::begin(animals), std::end(animals),
                          [family](const auto &a) { return a.family == family; }) > 3)
            selectControl(ui::ExpandPets);
        for (int i = 0; i < int(std::size(animals)); ++i) {
            if (familyOf(i) != family)
                continue;
            auto match = std::find_if(v.hits.begin(), v.hits.end(),
                                      [i](const auto &h) { return h.id == ui::Pet + i; });
            require(match != v.hits.end() && match->rect.Height > 85, "pet visible in drawer");
        }
    }
    v.snapshot = v.reduced = false;
    selectControl(ui::Pet + petIndex(L"tiger"));
    require(v.cfg.pet == petIndex(L"tiger") && v.playing < 0, "last wild pet");
    require(v.controlsDirty && v.lifting.size() == 2 && v.card.valid, "only the two selected cells move");
    for (int i = 0; i < 100 && (v.controlsDirty || v.dirty); ++i)
        advance();
    require(!v.controlsDirty && !v.dirty, "pet selection must settle");
    // Compare the settled overlay to a complete redraw at the same scale.
    auto &card = v.liveCard;
    std::vector<BYTE> settled(card.pixels, card.pixels + 4 * card.w * card.h);
    v.snapshot = v.reduced = true;
    v.invalidate();
    advance();
    require(v.lifting.empty() && std::equal(settled.begin(), settled.end(), card.pixels),
            "cached selection differs from full card");
    log << "Selection animation and cached card agree with full redraw" << std::endl;
    {
        ui::Preview preview;
        preview.start();
        ui::Thumb slot(0, 3, 55, 2, true);
        ui::Shot shot{0, 3, 2, true, L"#987253", .75};
        shot.thumbnail = .55f;
        auto waitForTint = [&] {
            const double end = now() + 8;
            for (;;) {
                bool pending = false;
                auto image = preview.thumb(slot, shot, pending);
                if (image && !pending)
                    return image;
                require(now() < end, "thumbnail worker timeout");
                Sleep(3);
            }
        };
        auto first = waitForTint();
        shot.color = L"#987253|#5E361B";
        bool pending = false;
        auto retained = preview.thumb(slot, shot, pending);
        require(pending && retained == first, "thumbnail disappeared while changing tint");
        require(waitForTint() != first, "new tint never appeared");
        log << "Colour changes retained the previous thumbnail until replacement" << std::endl;
    }
    v.wheel(v.maxScroll);
    v.render(0, {});
    auto opacity = std::find_if(v.hits.begin(), v.hits.end(), [](auto &h) { return h.id == ui::Opacity; });
    require(opacity != v.hits.end(), "opacity visible");
    click(649, int(opacity->rect.Y + 15));
    require(v.cfg.opacity == 10, "opacity drag");
    click(754, 42);
    click(675, 216);
    require(v.playing == 0, "action selection");
    // Off-screen layered-window smoke test, with the real model worker.
    // Never call SetSystemCursor or register for input in diagnostics.
    {
        Desktop multi;
        multi.screen({0, 0});
        auto generation = multi.generation;
        auto bounds = multi.area;
        multi.move({0, 0}, 0);
        // Force a display link change on single-monitor CI machines too.
        multi.monitor = reinterpret_cast<HMONITOR>(1);
        multi.dpi = 2;
        multi.screen({bounds.left, bounds.top});
        multi.move({bounds.left, bounds.top}, .016);
        require(multi.generation == generation && EqualRect(&bounds, &multi.area)
                    && multi.samples.back().x == 0 && multi.samples.back().y == 0,
                "monitor crossing reset the motion controller");
    }
    Desktop desktop;
    for (auto layer : {&desktop.body, &desktop.dot, &desktop.ball}) {
        layer->hwnd =
            CreateWindowEx(WS_EX_NOACTIVATE | WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOOLWINDOW, L"STATIC",
                           L"", WS_POPUP, 0, 0, 1, 1, nullptr, nullptr, instance, nullptr);
        check(layer->hwnd != nullptr);
    }
    const bool canExclude = SetWindowDisplayAffinity(desktop.body.hwnd, WDA_EXCLUDEFROMCAPTURE) != FALSE;
    for (bool show : {true, false, true}) {
        bool applied = desktop.showInCaptures(show);
        require(applied == (show || canExclude), "unexpected screenshot exclusion status");
        if (!applied) {
            log << "Window exclusion unavailable on this host, failure reported" << std::endl;
            continue;
        }
        for (HWND window : {desktop.body.hwnd, desktop.dot.hwnd, desktop.ball.hwnd}) {
            DWORD actual;
            require(GetWindowDisplayAffinity(window, &actual) &&
                        actual == (show ? WDA_NONE : WDA_EXCLUDEFROMCAPTURE),
                    "incorrect screenshot mode on desktop layer");
        }
    }
    desktop.area = {-14000, -14000, -12800, -13200};
    desktop.start(v.hwnd);
    CursorDot testCursor;
    require(!Config{}.front, "default pet remains in front of the click marker");
    cfg.pointer = Both; // The system cursor stays untouched throughout the test.
    cfg.front = true;
    for (int i = 0; i < 20; i++) {
        if (i == 10) {
            desktop.dpi = 2;
            desktop.reset();
            cfg.pet = 10;
        }
        POINT at{-13500 + i * 4, -13650};
        if (i >= 14) {
            double time = 10 + (i == 14 ? 0 : i == 15 ? 2.21 : 2.6 + (i - 16) * .2);
            desktop.presence.step(time, i < 17, false, false);
            desktop.pointer(cfg, at, false, testCursor);
            if (i == 15)
                require(desktop.markerAlpha > 0 && desktop.markerAlpha < 255, "marker fades near exit");
            if (i == 16) {
                require(desktop.presence.hidden() && !desktop.dot.visible, "full-screen exit");
                desktop.reset();
                desktop.hide();
                continue;
            }
            if (i == 17)
                require(desktop.dot.visible && desktop.markerAlpha == 255 &&
                            desktop.lastMarker.x == at.x && desktop.lastMarker.y == at.y,
                        "instant marker before body re-entry");
        }
        require(desktop.request(cfg, at, i * .016,
                                i > 1 && i < 8 ? L"drag"
                                : i == 8       ? L"drop"
                                               : L"",
                                false),
                "model busy");
        double deadline = now() + 10;
        MSG msg{};
        while (!PeekMessage(&msg, v.hwnd, failedPanel, petReady, PM_REMOVE)) {
            require(now() < deadline, "desktop timeout");
            Sleep(1);
        }
        require(desktop.present(cfg) && desktop.body.visible, "layer presentation");
        if (i >= 14)
            require(desktop.result.progress == desktop.presence.progress && testCursor.mode == 0,
                    "layer progress, no system cursor changes");
        if (i == 19) {
            HWND obstruction = CreateWindowEx(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TOPMOST, L"STATIC",
                                               L"", WS_POPUP, at.x - 1, at.y - 1, 3, 3,
                                               nullptr, nullptr, instance, nullptr);
            require(obstruction != nullptr, "test overlay");
            ShowWindow(obstruction, SW_SHOWNOACTIVATE);
            require(desktop.covered(at), "a partial overlay must not block the click hotspot");
            HWND front = GetForegroundWindow();
            for (bool dotFirst : {false, true}) {
                cfg.front = dotFirst;
                desktop.raise(cfg);
                require(!desktop.covered(at) && GetForegroundWindow() == front,
                        "restore group Z order without activation");
                HWND back = dotFirst ? desktop.body.hwnd : desktop.dot.hwnd;
                HWND top = dotFirst ? desktop.dot.hwnd : desktop.body.hwnd;
                require(GetWindow(back, GW_HWNDPREV) == top, "internal stacking preference");
                RECT r{};
                GetWindowRect(desktop.body.hwnd, &r);
                SetWindowPos(obstruction, top, r.left + 8, r.top + 8, 10, 10, SWP_NOACTIVATE);
                require(desktop.groupCovered(cfg), "window between pet and marker");
                desktop.raise(cfg);
                require(!desktop.groupCovered(cfg), "all cursor layers above other apps");
            }
            DestroyWindow(obstruction);
        }
        require(desktop.body.w == (i >= 10 ? 600 : 300), "DPI change");
        if (i == 7)
            require(desktop.ball.visible, "yarn layer missing");
    }
    desktop.stop();
    DestroyWindow(desktop.body.hwnd);
    DestroyWindow(desktop.dot.hwnd);
    DestroyWindow(desktop.ball.hwnd);
    log << "Worker, full-screen exit and marker re-entry at 100% and 200% passed" << std::endl;
    DestroyWindow(v.hwnd);
    log << "Win32 window controls, slider capture, toggles, scroll and actions passed" << std::endl;
}
} // namespace test
inline void diagnostics(HINSTANCE instance, const wstring &arg) {
    if (arg == L"--benchmark-desktop") {
        std::ofstream log("benchmark-desktop.txt");
        log << std::fixed << std::setprecision(2);
        test::combined(log, instance, true);
        return;
    }
    if (arg == L"--benchmark-pets") {
        test::benchmarkPets();
        return;
    }
    if (arg == L"--benchmark") {
        test::benchmark(instance);
        return;
    }
    ui::Window v;
    v.init();
    if (arg == L"--self-test")
        test::selfTest(v, instance);
    else
        test::screenshots(v);
}
