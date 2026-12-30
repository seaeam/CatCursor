#define NOMINMAX
#include "window.h"
#include "desktop.h"
#include "audio.h"
#include "diagnostics.h"
#include <cwctype>

constexpr wchar_t controlClass[] = L"CatCursor.Native";
constexpr wchar_t runKey[] = L"Software\\Microsoft\\Windows\\CurrentVersion\\Run";
struct App {
    Desktop desktop;
    CursorDot cursor;
    Sound audio;
    Shared shared;
    Config cfg;
    std::thread panel;
    HWND control = nullptr;
    NOTIFYICONDATA tray{};
    UINT taskbar = RegisterWindowMessage(L"TaskbarCreated");
    HANDLE timer = nullptr;
    std::filesystem::path prefs;
    bool held = false, drag = false, carrying = false, dirty = true, quit = false, failed = false,
         added = false, showOnCreate = false;
    POINT down{}, latestPointer{};
    bool pointerMoved = false;
    wstring action;
    double fps = 0, saveAt = 0;
    int frames = 0;
    bool missed = false;
    const wchar_t *tr(const wchar_t *cn, const wchar_t *en) { return cfg.tr(cn, en); }
    void save() {
        saveAt = 0;
        std::ofstream file(prefs);
        cfg.write(file);
    }
    void trayIcon() {
        if (!cfg.icon) {
            if (added)
                Shell_NotifyIcon(NIM_DELETE, &tray);
            added = false;
            return;
        }
        if (cfg.paused)
            wcscpy_s(tray.szTip, tr(L"猫猫光标 · 已暂停", L"Cat cursor · Paused"));
        else
            swprintf_s(tray.szTip, L"%ls · %.1f FPS", tr(L"猫猫光标", L"Cat cursor"), fps);
        added = Shell_NotifyIcon(added ? NIM_MODIFY : NIM_ADD, &tray) != FALSE;
    }
    void hotkey() {
        UnregisterHotKey(control, 1);
        cfg.keyUnavailable = cfg.hotkey < 3 && !RegisterHotKey(control, 1, MOD_SHIFT | MOD_ALT | MOD_NOREPEAT,
                                                               L"CPK"[cfg.hotkey]);
    }
    bool startup() {
        return RegGetValue(HKEY_CURRENT_USER, runKey, L"CatCursor", RRF_RT_REG_SZ, nullptr, nullptr,
                           nullptr) == ERROR_SUCCESS;
    }
    void startup(bool on) {
        if (!on)
            RegDeleteKeyValue(HKEY_CURRENT_USER, runKey, L"CatCursor");
        else {
            wchar_t path[MAX_PATH]{};
            GetModuleFileName(nullptr, path, MAX_PATH);
            wstring cmd = L"\"" + wstring(path) + L"\" --login";
            RegSetKeyValue(HKEY_CURRENT_USER, runKey, L"CatCursor", REG_SZ, cmd.c_str(),
                           DWORD((cmd.size() + 1) * sizeof(wchar_t)));
        }
        cfg.startup = startup();
    }
    void apply(Config next, bool fromPanel = false) {
        Config old = cfg;
        cfg = next;
        if (old.hotkey != cfg.hotkey)
            hotkey();
        if (old.startup != cfg.startup)
            startup(cfg.startup);
        cfg.captureFailed = old.captures == cfg.captures ? old.captureFailed
                                                        : !desktop.showInCaptures(cfg.captures);
        if (old.paused != cfg.paused || old.pet != cfg.pet) {
            held = drag = carrying = false;
            action.clear();
            desktop.presence = {};
            desktop.previewUntil = desktop.nextCheck = 0;
            desktop.reset();
            audio.stop();
            if (cfg.paused) {
                cursor.set(0);
                desktop.hide();
                CancelWaitableTimer(timer);
            }
        }
        if (old.front != cfg.front || old.everywhere != cfg.everywhere)
            desktop.style = -1;
        if (!cfg.sounds || old.volume != cfg.volume)
            audio.stop();
        if (old.icon != cfg.icon || old.zh != cfg.zh || old.paused != cfg.paused)
            trayIcon();
        dirty = true;
        saveAt = now() + .25;
        if (cfg.paused)
            save();
        if (fromPanel && cfg.startup == next.startup && cfg.keyUnavailable == next.keyUnavailable &&
            cfg.captureFailed == next.captureFailed)
            return;
        shared.store(cfg);
        if (auto w = shared.window.load())
            PostMessage(w, refresh, 0, 0);
    }
    void pause() {
        auto next = cfg;
        next.paused = !cfg.paused;
        apply(next);
    }
    void open() {
        if (HWND w = shared.window.load())
            PostMessage(w, reopen, 0, 0);
        else
            showOnCreate = true;
    }
    void menu() {
        // Allow native tracking throughout the modal menu loop.
        cursor.set(0);
        desktop.dot.hide();
        HMENU m = CreatePopupMenu(), pets = CreatePopupMenu(), states = CreatePopupMenu();
        auto item = [](HMENU h, int id, const wchar_t *title, bool on = false) {
            AppendMenu(h, MF_STRING | (on ? MF_CHECKED : 0), id, title);
        };
        item(m, 1, tr(L"设置…", L"Settings…"));
        bool offer = shared.updateAvailable;
        item(m, 2, offer ? tr(L"立即更新", L"Update now") : tr(L"检查更新…", L"Check for updates…"));
        // Keep pet commands separate from size 116 and action commands.
        constexpr int firstPet = 300;
        for (int family = 0; family < int(std::size(families)); ++family) {
            HMENU group = CreatePopupMenu();
            for (int i = 0; i < int(std::size(animals)); ++i)
                if (familyOf(i) == family)
                    item(group, firstPet + i, cfg.name(i), i == cfg.pet);
            const auto &label = families[family];
            AppendMenu(pets, MF_POPUP | (familyOf(cfg.pet) == family ? MF_CHECKED : 0),
                       UINT_PTR(group), tr(label.zh, label.en));
        }
        AppendMenu(m, MF_POPUP, UINT_PTR(pets), tr(L"宠物", L"Pets"));
        for (int i = 0; i < int(std::size(clips)); i++)
            item(states, 200 + i, cfg.zh ? clips[i].zh : englishClips[i]);
        AppendMenu(m, MF_POPUP | (cfg.paused ? MF_GRAYED : 0), UINT_PTR(states),
                   tr(L"动作预览", L"Preview actions"));
        AppendMenu(m, MF_SEPARATOR, 0, nullptr);
        item(m, 55, tr(L"小", L"Small"), cfg.size == 55);
        item(m, 95, tr(L"中", L"Medium"), cfg.size == 95);
        item(m, 116, tr(L"大", L"Large"), cfg.size == 116);
        item(m, 6, tr(L"拖动时推毛线球", L"Push yarn while dragging"), cfg.yarn);
        item(m, 7, tr(L"动物音效", L"Sounds"), cfg.sounds);
        item(m, 8, tr(L"低占用模式（60 帧）", L"Low power mode (60 FPS)"), cfg.lowPower);
        item(m, 9, tr(L"登录时启动", L"Open at login"), cfg.startup);
        AppendMenu(m, MF_SEPARATOR, 0, nullptr);
        item(m, 3,
             cfg.paused ? tr(L"恢复猫猫光标", L"Resume")
                        : tr(L"暂停并恢复系统指针", L"Pause and restore pointer"));
        item(m, 4, tr(L"退出", L"Quit"));
        POINT p{};
        GetCursorPos(&p);
        SetForegroundWindow(control);
        int id = TrackPopupMenu(m, TPM_RETURNCMD | TPM_RIGHTBUTTON, p.x, p.y, 0, control, nullptr);
        DestroyMenu(m);
        PostMessage(control, WM_NULL, 0, 0);
        dirty = true;
        auto next = cfg;
        if (id == 1)
            open();
        else if (id == 2) {
            if (auto window = shared.window.load())
                PostMessage(window, showUpdates, offer, 0);
        }
        else if (id == 3)
            pause();
        else if (id == 4)
            quit = true;
        else if (id >= 200 && id < 200 + int(std::size(clips))) {
            action = L"preview:" + wstring(clips[id - 200].key);
            desktop.previewUntil = now() + clips[id - 200].duration;
        }
        else if (id) {
            if (id >= firstPet && id < firstPet + int(std::size(animals)))
                next.pet = id - firstPet;
            if (id == 55 || id == 95 || id == 116)
                next.size = id;
            if (id == 6)
                next.yarn = !cfg.yarn;
            if (id == 7)
                next.sounds = !cfg.sounds;
            if (id == 8)
                next.lowPower = !cfg.lowPower;
            if (id == 9)
                next.startup = !cfg.startup;
            apply(next);
        }
    }
    void input(HRAWINPUT h) {
        if (cfg.paused)
            return;
        RAWINPUT ri{};
        UINT len = sizeof(ri);
        if (GetRawInputData(h, RID_INPUT, &ri, &len, sizeof(RAWINPUTHEADER)) == UINT(-1))
            return;
        auto &m = ri.data.mouse;
        auto f = m.usButtonFlags;
        bool absolute = (m.usFlags & MOUSE_MOVE_ABSOLUTE) != 0;
        if (!f && !absolute && !m.lLastX && !m.lLastY)
            return;
        double t = now();
        POINT p{};
        if (!GetCursorPos(&p))
            return;
        if (!f && absolute && p.x == latestPointer.x && p.y == latestPointer.y)
            return;
        dirty = true;
        latestPointer = p;
        pointerMoved = true;
        desktop.move(p, t);
        if (f & RI_MOUSE_LEFT_BUTTON_DOWN) {
            held = true;
            down = p;
            if (cfg.clicks)
                action = L"left";
        }
        if (f & RI_MOUSE_LEFT_BUTTON_UP)
            held = false;
        if (cfg.clicks && (f & RI_MOUSE_RIGHT_BUTTON_DOWN))
            action = L"right";
        if (cfg.clicks && (f & RI_MOUSE_MIDDLE_BUTTON_DOWN))
            action = L"both";
        if (cfg.scroll && (f & (RI_MOUSE_WHEEL | RI_MOUSE_HWHEEL))) {
            double delta = static_cast<SHORT>(m.usButtonData);
            if (f & RI_MOUSE_HWHEEL)
                desktop.wheelX += delta;
            if (f & RI_MOUSE_WHEEL)
                desktop.wheelY -= delta;
        }
    }
    static LRESULT CALLBACK proc(HWND w, UINT msg, WPARAM wp, LPARAM lp) {
        auto self = (App *)GetWindowLongPtr(w, GWLP_USERDATA);
        if (self)
            try {
                switch (msg) {
                case petReady:
                    if (self->desktop.present(self->cfg)) {
                        ++self->frames;
                        self->audio.spin(self->cfg, self->desktop.turning);
                    }
                    return 0;
                case WM_INPUT:
                    self->input(reinterpret_cast<HRAWINPUT>(lp));
                    break;
                case WM_DISPLAYCHANGE:
                    self->desktop.monitor = nullptr;
                    break;
                case WM_HOTKEY:
                    if (wp == 1)
                        self->pause();
                    return 0;
                case changed:
                    self->apply(self->shared.consume(), true);
                    return 0;
                case playCall:
                    self->audio.call(self->cfg, true);
                    return 0;
                case reopen:
                    self->open();
                    return 0;
                case trayEvent:
                    if (lp == WM_RBUTTONUP)
                        self->menu();
                    if (lp == WM_LBUTTONUP)
                        self->open();
                    if (lp == WM_LBUTTONDBLCLK)
                        self->pause();
                    return 0;
                case failedPanel:
                    self->failed = self->quit = true;
                    return 0;
                case WM_CLOSE:
                    self->quit = true;
                    return 0;
                case WM_ENDSESSION:
                    if (wp)
                        self->quit = true;
                    return 0;
                }
                if (msg == self->taskbar)
                    self->trayIcon();
            } catch (...) {
                self->failed = self->quit = true;
            }
        return DefWindowProc(w, msg, wp, lp);
    }
    void init(HINSTANCE inst, bool login, bool paused) {
        WNDCLASS cls{};
        cls.lpfnWndProc = proc;
        cls.hInstance = inst;
        cls.lpszClassName = controlClass;
        check(RegisterClass(&cls) != 0);
        auto window = [&](DWORD extra, const wchar_t *name) {
            HWND w = CreateWindowEx(WS_EX_TOOLWINDOW | extra, controlClass, name, WS_POPUP, 0, 0, 1, 1,
                                    nullptr, nullptr, inst, nullptr);
            check(w != nullptr);
            SetWindowLongPtr(w, GWLP_USERDATA, (LONG_PTR)this);
            return w;
        };
        shared.control = control = window(0, L"CatCursor");
        DWORD flags = WS_EX_NOACTIVATE | WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOPMOST;
        desktop.body.hwnd = window(flags, L"Pet");
        desktop.ball.hwnd = window(flags, L"Yarn");
        desktop.dot.hwnd = window(flags, L"Marker");
        wchar_t path[MAX_PATH]{};
        auto n = GetEnvironmentVariable(L"LOCALAPPDATA", path, MAX_PATH);
        check(n > 0 && n < MAX_PATH);
        prefs = std::filesystem::path(path) / L"CatCursor";
        std::filesystem::create_directories(prefs);
        prefs /= L"preferences.txt";
        std::ifstream input(prefs);
        cfg.read(input);
        cfg.paused = paused;
        cfg.startup = startup();
        timer =
            CreateWaitableTimerEx(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
        if (!timer)
            timer = CreateWaitableTimer(nullptr, FALSE, nullptr);
        check(timer != nullptr);
        desktop.start(control);
        cursor.init();
        cfg.captureFailed = !desktop.showInCaptures(cfg.captures);
        hotkey();
        RAWINPUTDEVICE mouse{1, 2, RIDEV_INPUTSINK, control};
        check(RegisterRawInputDevices(&mouse, 1, sizeof(mouse)) != FALSE);
        tray.cbSize = sizeof(tray);
        tray.hWnd = control;
        tray.uID = 1;
        tray.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP;
        tray.uCallbackMessage = trayEvent;
        tray.hIcon = LoadIcon(inst, MAKEINTRESOURCE(106));
        trayIcon();
        shared.store(cfg);
        panel = std::thread([this, login, inst]() {
            HRESULT hr = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
            try {
                ui::Window window;
                window.run(shared, inst, !login);
            } catch (...) {
                shared.window = nullptr;
                PostMessage(control, failedPanel, 0, 0);
            }
            if (SUCCEEDED(hr))
                CoUninitialize();
        });
    }
    ~App() {
        cursor.set(0);
        desktop.stop();
        if (added)
            Shell_NotifyIcon(NIM_DELETE, &tray);
        if (control)
            UnregisterHotKey(control, 1);
        if (timer)
            CloseHandle(timer);
        if (panel.joinable()) {
            shared.stopping = true;
            if (HWND w = shared.window.load()) {
                HWND modal = GetLastActivePopup(w);
                if (modal != w)
                    PostMessage(modal, WM_CLOSE, 0, 0);
                PostMessage(w, stopPanel, 0, 0);
            }
            panel.join();
        }
        if (saveAt)
            save();
        for (HWND w : {desktop.body.hwnd, desktop.ball.hwnd, desktop.dot.hwnd, control})
            if (w)
                DestroyWindow(w);
    }
    void tick(double t) {
        POINT p{};
        if (!GetCursorPos(&p)) {
            missed = false;
            held = drag = carrying = false;
            action.clear();
            desktop.presence = {};
            desktop.previewUntil = desktop.nextCheck = 0;
            desktop.reset();
            cursor.set(0);
            desktop.hide();
            desktop.sleeping = true;
            audio.stop();
            return;
        }
        desktop.screen(p);
        int change = audio.volume.change(t);
        if (!audio.volume.audible)
            audio.stop();
        // Changing volume while a movie is playing must not wake the pet.
        if (change && cfg.reactVolume && !held && !drag && !desktop.presence.progress)
            action = change > 0 ? L"up" : L"down";
        if (held && !(GetAsyncKeyState(VK_LBUTTON) & 0x8000))
            held = false;
        bool was = drag;
        drag = held && (drag || std::hypot(p.x - down.x, p.y - down.y) >= 3);
        if (!was && drag)
            carrying = cfg.yarn;
        if (!drag)
            carrying = false;
        if (drag)
            action = carrying ? L"drag" : L"hold";
        else if (was)
            action = L"drop";
        bool busy = CursorDot::isBusy();
        bool pressed = held;
        if (desktop.fullScreen && !pressed) {
            for (int key : {VK_LBUTTON, VK_RBUTTON, VK_MBUTTON, VK_XBUTTON1, VK_XBUTTON2}) {
                if (GetAsyncKeyState(key) & 0x8000) {
                    pressed = true;
                    break;
                }
            }
        }
        bool wasHidden = desktop.presence.hidden();
        desktop.scene(cfg, p, t, pressed || drag || busy || !action.empty());
        desktop.pointer(cfg, p, carrying, cursor);
        if (desktop.presence.hidden()) {
            if (!wasHidden) {
                desktop.reset();
                desktop.hide();
                audio.stop();
            }
            desktop.sleeping = true;
            missed = false;
            return;
        }
        if (desktop.presence.progress)
            desktop.sleeping = false;
        missed = !desktop.request(cfg, p, t, action, busy);
        if (missed)
            return;
        if (action == L"up" || action == L"down" || action == L"preview:meow")
            audio.call(cfg, action != L"down");
        action.clear();
    }
    void run() {
        double last = -1, deadline = 0, armed = -1, report = now();
        HANDLE waits[] = {timer, cursor.guard};
        while (!quit) {
            MSG msg;
            for (int i = 0; i < 64 && PeekMessage(&msg, nullptr, 0, 0, PM_REMOVE); i++) {
                TranslateMessage(&msg);
                DispatchMessage(&msg);
            }
            if (quit)
                break;
            // Move once per batch of raw input, independent of the model worker.
            if (pointerMoved) {
                pointerMoved = false;
                if (!cfg.paused && desktop.dot.visible && PtInRect(&desktop.area, latestPointer))
                    desktop.moveMarker(latestPointer);
            }
            if (showOnCreate && shared.window.load()) {
                showOnCreate = false;
                open();
            }
            double t = now();
            if (saveAt && t >= saveAt)
                save();
            if (!cfg.paused) {
                double interval = 1. / (cfg.lowPower ? 60 : 120);
                if (dirty) {
                    deadline = std::min(deadline, last + interval);
                    dirty = false;
                }
                if (missed && !desktop.working)
                    deadline = t;
                if (t >= deadline) {
                    tick(t);
                    last = t;
                    deadline = ui::nextFrame(deadline, t,
                                             desktop.sleeping && t >= desktop.activeUntil ? .1 : interval);
                    if (t - report >= 2) {
                        fps = frames / (t - report);
                        frames = 0;
                        report = t;
                        trayIcon();
                    }
                }
                if (now() >= deadline)
                    continue;
                if (armed != deadline) {
                    LARGE_INTEGER due;
                    due.QuadPart = -std::max(1LL, (long long)ceil((deadline - now()) * 1e7));
                    check(SetWaitableTimer(timer, &due, 0, nullptr, nullptr, FALSE) != FALSE);
                    armed = deadline;
                }
            } else {
                armed = -1;
                report = t;
                frames = 0;
            }
            DWORD result = MsgWaitForMultipleObjectsEx(2, waits, INFINITE, QS_ALLINPUT, MWMO_INPUTAVAILABLE);
            if (result == WAIT_OBJECT_0)
                armed = -1;
            check(result != WAIT_FAILED && result != WAIT_OBJECT_0 + 1);
        }
        check(!failed);
    }
};

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, LPWSTR commandLine, int) {
    // Windows PowerShell's Start-Process can append a space to the last argument.
    std::wstring args(commandLine);
    while (!args.empty() && std::iswspace(args.back()))
        args.pop_back();
    if (args.compare(0, 8, L"--guard ") == 0)
        return guardMain(args.c_str());
    if (args == L"--restore")
        return restoreScheme() ? 0 : 1;
    DWORD parent = 0;
    int paused = 0;
    bool updated = swscanf_s(args.c_str(), L"--updated %lu %d", &parent, &paused) == 2;
    if (updated && !updates::finish(parent))
        return 1;
    bool test = args == L"--self-test" || args == L"--benchmark" || args == L"--benchmark-pets" ||
                args == L"--benchmark-desktop" || args == L"--render-settings";
    HANDLE single = nullptr;
    if (!test) {
        single = CreateMutex(nullptr, FALSE, L"Local\\CatCursor.Windows");
        if (!single || GetLastError() == ERROR_ALREADY_EXISTS) {
            HWND other = FindWindow(controlClass, L"CatCursor");
            if (other) {
                DWORD pid = 0;
                GetWindowThreadProcessId(other, &pid);
                AllowSetForegroundWindow(pid);
                PostMessage(other, reopen, 0, 0);
            }
            if (single)
                CloseHandle(single);
            return other ? 0 : 2;
        }
    }
    if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED)))
        return 1;
    Gdiplus::GdiplusStartupInput input;
    ULONG_PTR token = 0;
    if (Gdiplus::GdiplusStartup(&token, &input, nullptr) != Gdiplus::Ok)
        return 1;
    int result = 0;
    try {
        if (test)
            diagnostics(instance, args);
        else {
            App app;
            app.init(instance, updated || args == L"--login", updated && paused);
            app.run();
        }
    } catch (const std::exception &e) {
        result = 1;
        if (test)
            std::ofstream("failure.txt") << e.what();
        else
            MessageBox(nullptr,
                       L"猫猫光标运行失败，已尝试恢复系统指针。\nCat cursor stopped and attempted to restore "
                       L"your pointer.",
                       L"Cat cursor", MB_ICONERROR);
    }
    Gdiplus::GdiplusShutdown(token);
    CoUninitialize();
    if (single)
        CloseHandle(single);
    return result;
}
