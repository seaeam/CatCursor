#pragma once
#include "settings.h"
#include <windowsx.h>
#include <commdlg.h>
#include <shellapi.h>
#include <thread>
#include <future>
#include <ctime>

namespace ui {
struct Window : SettingsView {
    HWND hwnd = nullptr;
    Shared *shared = nullptr;
    bool done = false, error = false, tracking = false;
    double deadline = 0;
    int refreshRate = 60;
    static constexpr UINT_PTR checkTimer = 100, pickerTimer = 101;
    bool automatic = false;
    std::future<updates::Package> release;
    std::future<std::vector<BYTE>> download;

    void scheduleUpdate() {
        if (!shared)
            return;
        KillTimer(hwnd, checkTimer);
        if (cfg.checkUpdates) {
            auto now = std::time(nullptr);
            auto delay = canInstall() || updating() ? 86400LL
                         : cfg.nextUpdateCheck > now ? cfg.nextUpdateCheck - now : 10LL;
            SetTimer(hwnd, checkTimer, UINT(std::clamp(delay, 10LL, 86400LL) * 1000), nullptr);
        }
    }
    void updatePhase(Phase next) {
        phase = next;
        shared->updateAvailable = canInstall();
        top.valid = card.valid = false;
        dirty = true;
    }
    // Workers own their data and never keep the window object alive on quit.
    template<class Function> auto background(Function job) {
        std::packaged_task<decltype(job())()> task(std::move(job));
        auto result = task.get_future();
        std::thread([w = hwnd, work = std::move(task)]() mutable {
            work();
            PostMessage(w, updateDone, 0, 0);
        }).detach();
        return result;
    }
    void startUpdate(bool scheduled, bool install) {
        if (!shared || updating())
            return;
        automatic = scheduled;
        try {
            if (install && canInstall()) {
                updatePhase(Phase::Downloading);
                download = background([p = package] { return p.download(); });
            } else {
                updatePhase(Phase::Checking);
                release = background([] { return updates::Package::latest(); });
            }
        } catch (...) {
            updatePhase(install ? Phase::InstallFailed : Phase::CheckFailed);
        }
    }
    void completeUpdate() {
        if (phase == Phase::Checking) {
            if (!release.valid() || release.wait_for(std::chrono::seconds(0)) != std::future_status::ready)
                return;
            if (automatic && !cfg.checkUpdates) {
                updatePhase(Phase::Idle);
                return;
            }
            try {
                package = release.get();
                updatePhase(package.tag.empty() ? Phase::Current : Phase::Available);
                cfg.nextUpdateCheck = canInstall() ? 0 : std::time(nullptr) + 86400;
                if (canInstall() && automatic && cfg.installUpdates)
                    startUpdate(true, true);
            } catch (...) {
                updatePhase(Phase::CheckFailed);
                cfg.nextUpdateCheck = std::time(nullptr) + 3600;
            }
            publish();
            scheduleUpdate();
        } else if (phase == Phase::Downloading && download.valid() &&
                   download.wait_for(std::chrono::seconds(0)) == std::future_status::ready) {
            if (automatic && !cfg.installUpdates) {
                download = {};
                updatePhase(Phase::Available);
                return;
            }
            try {
                auto bytes = download.get();
                updatePhase(Phase::Installing);
                updates::install(package, bytes, cfg.paused);
                PostMessage(shared->control, WM_CLOSE, 0, 0);
            } catch (...) {
                updatePhase(Phase::InstallFailed);
            }
        }
    }
    void updateRate() {
        MONITORINFOEX monitor{};
        monitor.cbSize = sizeof(monitor);
        DEVMODE mode{};
        mode.dmSize = sizeof(mode);
        if (GetMonitorInfo(MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST), &monitor) &&
            EnumDisplaySettings(monitor.szDevice, ENUM_CURRENT_SETTINGS, &mode))
            refreshRate = std::clamp(int(mode.dmDisplayFrequency), 60, 120);
    }
    double interval() const {
        int cap = cfg.lowPower ? 60 : refreshRate;
        if (dirty || controlsDirty || pressed || transitionTop)
            return 1. / cap;
        return 1. / ((playing >= 0 || gaze.moving()) ? 60 : 30);
    }
    void publish() {
        if (isSlider(pressed))
            controlsDirty = true;
        else
            invalidate();
        if (shared)
            shared->publish(cfg);
    }
    void sync() {
        auto next = shared->snapshot();
        if (isSlider(pressed) && next.pet == cfg.pet && next.paused == cfg.paused)
            return;
        if (next.pet != cfg.pet) {
            playing = -1;
            family = familyOf(next.pet);
        }
        if (cfg.pet != next.pet || cfg.zh != next.zh || cfg.style(cfg.pet) != next.style(next.pet) ||
            cfg.shading != next.shading)
            invalidate();
        else {
            info.valid = card.valid = false;
            dirty = true;
        }
        cfg = next;
        SetWindowText(hwnd, tr(L"猫猫光标", L"Cat cursor"));
    }
    void fileError() {
        MessageBox(hwnd,
                   tr(L"请选择由猫猫光标导出的 .catcursor 文件，或检查文件权限。",
                      L"Choose a .catcursor preset exported by Cat cursor, or check file permissions."),
                   tr(L"无法读写宠物文件", L"Could not read or save pet"), MB_ICONWARNING);
    }
    void load(const wchar_t *file) {
        if (!vm.runtime)
            vm.init();
        std::ifstream input(std::filesystem::path(file), std::ios::binary);
        char data[4097];
        input.read(data, sizeof data);
        auto n = int(input.gcount());
        if (_wcsicmp(PathFindExtension(file), L".catcursor") || !n || n > 4096 ||
            !cfg.importPet(vm, wide(data, n))) {
            fileError();
            return;
        }
        playing = -1;
        family = familyOf(cfg.pet);
        resetScroll();
        publish();
    }
    void fileDialog(bool save) {
        wchar_t path[MAX_PATH]{};
        if (save)
            swprintf_s(path, L"%ls.catcursor", cfg.key());
        OPENFILENAME dialog{sizeof(dialog)};
        dialog.hwndOwner = hwnd;
        dialog.lpstrFilter = L"Cat cursor (*.catcursor)\0*.catcursor\0";
        dialog.lpstrDefExt = L"catcursor";
        dialog.lpstrFile = path;
        dialog.nMaxFile = MAX_PATH;
        dialog.Flags = OFN_NOCHANGEDIR | OFN_PATHMUSTEXIST | (save ? OFN_OVERWRITEPROMPT : OFN_FILEMUSTEXIST);
        if (save && GetSaveFileName(&dialog)) {
            std::ofstream file(std::filesystem::path(path), std::ios::binary);
            file << cfg.preset();
            file.close();
            if (!file)
                fileError();
        } else if (!save && GetOpenFileName(&dialog))
            load(path);
    }
    DWORD paintFrame() {
        double t = now();
        bool live = (!cfg.paused && !reduced) || playing >= 0;
        // Don't wait for the next 30 Hz breathing frame after input.
        if (dirty || controlsDirty)
            deadline = std::min(deadline, lastTick + interval());
        if ((dirty || controlsDirty || live) && t >= deadline) {
            POINT p{};
            GetCursorPos(&p);
            ScreenToClient(hwnd, &p);
            auto area = render(t, local(p.x, p.y));
            if (!IsRectEmpty(&area)) {
                InvalidateRect(hwnd, &area, FALSE);
                UpdateWindow(hwnd);
            }
            deadline = nextFrame(deadline, t, interval());
        }
        if (dirty || controlsDirty || live)
            return DWORD(std::max(0., ceil((deadline - now()) * 1000)));
        return INFINITE;
    }
    void color(bool stripe) {
        COLORREF custom[16]{};
        CHOOSECOLOR picker{sizeof(picker)};
        const int pet = cfg.pet;
        auto &dest = stripe ? cfg.stripes[pet] : cfg.colors[pet];
        int value = stripe && dest.size() == 7 ? int(wcstol(dest.c_str() + 1, nullptr, 16))
                    : cfg.tint().empty()       ? cfg.baseFur()
                                              : cfg.rgb();
        picker.hwndOwner = hwnd;
        picker.lpCustColors = custom;
        picker.rgbResult = RGB(value >> 16, value >> 8, value);
        picker.Flags = CC_RGBINIT | CC_FULLOPEN;
        // ChooseColor runs a nested message loop. Let the owner paint on
        // its normal frame deadlines until the native dialog returns.
        SetTimer(hwnd, pickerTimer, 16, nullptr);
        BOOL accepted = ChooseColor(&picker);
        KillTimer(hwnd, pickerTimer);
        if (!accepted || pet != cfg.pet)
            return;
        wchar_t buf[8];
        auto c = picker.rgbResult;
        swprintf_s(buf, L"#%02X%02X%02X", GetRValue(c), GetGValue(c), GetBValue(c));
        if (_wcsicmp(dest.c_str(), buf) == 0)
            return;
        dest = buf;
        publish();
    }
    void activate(int id) {
        dirty = true;
        if (id == Custom || id == CustomStripe) {
            color(id == CustomStripe);
            return;
        }
        card.valid = false;
        if (id >= Pet && id < ActionId) {
            preview.clear();
            cfg.pet = id - Pet;
            playing = -1;
        } else if (id >= Tab && id < Tab + 3) {
            if (tab == id - Tab)
                return;
            transition(211);
            tab = id - Tab;
            resetScroll();
            return;
        } else if (id >= Group && id < Group + int(std::size(families))) {
            if (family == id - Group)
                return;
            transition(211);
            family = id - Group;
            expanded = false;
            resetScroll();
            return;
        } else if (id >= Fur && id < Fur + 6)
            cfg.colors[cfg.pet] = cfg.swatches()[id - Fur].hex;
        else if (id >= Pointer && id < Pointer + 3)
            cfg.pointer = id - Pointer;
        else if (id >= ActionId && id < Tile + int(std::size(actions))) {
            playing = id >= Tile ? actions[id - Tile] : id - ActionId;
            wakingFromSleep = false;
            started = now();
            if (playing == 14 && shared)
                PostMessage(shared->control, playCall, 0, 0);
            return;
        } else
            switch (id) {
            case Avatar:
            case Pets:
                open(Pets);
                return;
            case States:
            case All:
                open(States);
                return;
            case Settings:
                open(Settings);
                return;
            case Close:
                open(None);
                return;
            case Enable:
                cfg.paused = !cfg.paused;
                break;
            case Quit:
                if (shared)
                    PostMessage(shared->control, WM_CLOSE, 0, 0);
                return;
            case Front:
                cfg.front = !cfg.front;
                break;
            case Everywhere:
                cfg.everywhere = !cfg.everywhere;
                break;
            case Captures:
                cfg.captures = !cfg.captures;
                break;
            case Keep:
                cfg.pointer = cfg.pointer == Both ? Dot : Both;
                break;
            case Clicks:
                cfg.clicks = !cfg.clicks;
                break;
            case Scroll:
                cfg.scroll = !cfg.scroll;
                break;
            case Yarn:
                cfg.yarn = !cfg.yarn;
                break;
            case VolumeKeys:
                cfg.reactVolume = !cfg.reactVolume;
                break;
            case Sounds:
                cfg.sounds = !cfg.sounds;
                break;
            case Startup:
                cfg.startup = !cfg.startup;
                break;
            case UpdateNow:
                startUpdate(false, canInstall());
                return;
            case DownloadManually:
                ShellExecute(hwnd, L"open", L"https://github.com/seaeam/CatCursor/releases/latest",
                             nullptr, nullptr, SW_SHOWNORMAL);
                return;
            case AutoCheck:
                cfg.checkUpdates = !cfg.checkUpdates;
                if (!cfg.checkUpdates)
                    cfg.installUpdates = false;
                scheduleUpdate();
                break;
            case AutoInstall:
                cfg.installUpdates = !cfg.installUpdates;
                if (cfg.installUpdates)
                    cfg.checkUpdates = true;
                scheduleUpdate();
                break;
            case Hotkey:
                cfg.hotkey = (cfg.hotkey + 1) % 4;
                cfg.keyUnavailable = false;
                break;
            case Power:
                cfg.lowPower = !cfg.lowPower;
                break;
            case Icon:
                cfg.icon = !cfg.icon;
                break;
            case Lang:
            case Lang + 1:
                cfg.zh = id == Lang;
                break;
            case Shading:
                cfg.shading = !cfg.shading;
                break;
            case ExpandPets:
                expanded = !expanded;
                resetScroll();
                return;
            case Stripes:
                cfg.stripes[cfg.pet] = cfg.stripeMode() == L"off" ? L"auto" : L"off";
                break;
            case AutoStripe:
                cfg.stripes[cfg.pet] = L"auto";
                break;
            case Import:
            case Export:
                fileDialog(id == Export);
                return;
            default:
                return;
            }
        publish();
    }
    void drag(float x) {
        if (!isSlider(pressed))
            return;
        int &value = sliderValue(pressed);
        int update = sliderDrag.valueAt(x - offsetX);
        if (value != update) {
            value = update;
            publish();
        }
    }
    void wheel(float delta) {
        card.valid = false;
        scrollTarget = std::clamp(scrollTarget + delta, 0.f, maxScroll);
        dirty = true;
    }
    void key(int vk) {
        if (vk == VK_ESCAPE) {
            if (drawer)
                open(None);
            else
                ShowWindow(hwnd, SW_HIDE);
            return;
        }
        if (vk == VK_TAB && !hits.empty()) {
            int i = 0, n = int(hits.size());
            while (i < n && hits[i].id != focus)
                i++;
            focus = hits[(i + (GetKeyState(VK_SHIFT) < 0 ? n - 1 : i == n ? 0 : 1)) % n].id;
            dirty = true;
            return;
        }
        if (vk == VK_SPACE || vk == VK_RETURN)
            activate(focus);
        if (vk == VK_UP || vk == VK_DOWN || vk == VK_PRIOR || vk == VK_NEXT)
            wheel((vk == VK_UP || vk == VK_PRIOR ? -1.f : 1.f) *
                  (vk == VK_UP || vk == VK_DOWN ? 44.f : 260.f));
        if ((vk == VK_LEFT || vk == VK_RIGHT) && isSlider(focus)) {
            int &value = sliderValue(focus);
            auto range = sliderRange(focus);
            value = std::clamp(value + (vk == VK_RIGHT ? 1 : -1), range.minimum, range.maximum);
            publish();
        }
    }
    PointF local(int x, int y) const { return {(x - ox) / scale, (y - oy) / scale}; }
    LRESULT message(UINT msg, WPARAM wp, LPARAM lp) {
        PointF pt = local(GET_X_LPARAM(lp), GET_Y_LPARAM(lp));
        switch (msg) {
        case WM_TIMER:
            if (wp == pickerTimer && frame.dib && IsWindowVisible(hwnd) && !IsIconic(hwnd))
                paintFrame();
            if (wp == checkTimer && cfg.checkUpdates)
                startUpdate(true, false);
            return 0;
        case updateDone:
            completeUpdate();
            return 0;
        case showUpdates:
            if (drawer != Settings)
                open(Settings);
            tab = 2;
            resetScroll();
            scrollTarget = 180;
            startUpdate(false, wp != 0);
            [[fallthrough]];
        case reopen:
            sync();
            ShowWindow(hwnd, IsIconic(hwnd) ? SW_RESTORE : SW_SHOW);
            SetForegroundWindow(hwnd);
            return 0;
        case refresh:
            sync();
            return 0;
        case stopPanel:
            done = true;
            return 0;
        case WM_CLOSE:
            preview.clear();
            ShowWindow(hwnd, SW_HIDE);
            return 0;
        case WM_SETTINGCHANGE:
        case WM_SHOWWINDOW: {
            BOOL animate = TRUE;
            SystemParametersInfo(SPI_GETCLIENTAREAANIMATION, 0, &animate, 0);
            reduced = !animate;
            lastTick = 0;
            dirty = true;
            return 0;
        }
        case WM_DISPLAYCHANGE:
        case WM_EXITSIZEMOVE:
            updateRate();
            return 0;
        case WM_DPICHANGED: {
            RECT r = *reinterpret_cast<RECT *>(lp);
            SetWindowPos(hwnd, nullptr, r.left, r.top, r.right - r.left, r.bottom - r.top,
                         SWP_NOACTIVATE | SWP_NOZORDER);
            return 0;
        }
        case WM_GETMINMAXINFO:
            reinterpret_cast<MINMAXINFO *>(lp)->ptMinTrackSize = {700, 510};
            return 0;
        case WM_SIZE:
            if (wp == SIZE_MINIMIZED)
                preview.clear();
            else if (LOWORD(lp) && HIWORD(lp))
                layout(LOWORD(lp), HIWORD(lp));
            return 0;
        case WM_DROPFILES: {
            HDROP drop = (HDROP)wp;
            wchar_t path[MAX_PATH]{};
            DragQueryFile(drop, 0, path, MAX_PATH);
            DragFinish(drop);
            load(path);
            return 0;
        }
        case WM_KEYDOWN:
            key(int(wp));
            return 0;
        case WM_MOUSEWHEEL:
            wheel(-float(GET_WHEEL_DELTA_WPARAM(wp)) * .55f);
            return 0;
        case WM_MOUSELEAVE:
            tracking = false;
            hover = 0;
            dirty = true;
            return 0;
        case WM_MOUSEMOVE: {
            if (!tracking) {
                TRACKMOUSEEVENT ev{sizeof(ev), TME_LEAVE, hwnd, 0};
                tracking = TrackMouseEvent(&ev) != 0;
            }
            int h = find(pt);
            if (hover != h && !pressed) {
                hover = h;
                dirty = true;
            }
            if (pressed)
                drag(pt.X);
            return 0;
        }
        case WM_SETCURSOR:
            if (LOWORD(lp) == HTCLIENT && hover) {
                SetCursor(LoadCursor(nullptr, IDC_HAND));
                return TRUE;
            }
            break;
        case WM_LBUTTONDOWN:
            focus = 0;
            pressed = find(pt);
            dirty = true;
            if (pressed) {
                SetCapture(hwnd);
                if (isSlider(pressed))
                    sliderDrag.begin(pt.X - offsetX, sliderValue(pressed), sliderRange(pressed));
                drag(pt.X);
            } else if (pt.Y >= 0 && pt.Y < 78 && pt.X < 704) {
                ReleaseCapture();
                SendMessage(hwnd, WM_NCLBUTTONDOWN, HTCAPTION, GetMessagePos());
            }
            return 0;
        case WM_LBUTTONUP: {
            int id = pressed;
            drag(pt.X);
            pressed = 0;
            ReleaseCapture();
            if (id && id == find(pt))
                activate(id);
            dirty = true;
            return 0;
        }
        case WM_CAPTURECHANGED:
            pressed = 0;
            dirty = true;
            return 0;
        case WM_ERASEBKGND:
            return 1;
        case WM_PAINT: {
            PAINTSTRUCT ps{};
            auto dc = BeginPaint(hwnd, &ps);
            auto r = ps.rcPaint;
            if (frame.dib)
                BitBlt(dc, r.left, r.top, r.right - r.left, r.bottom - r.top, frame.dc, r.left, r.top,
                       SRCCOPY);
            EndPaint(hwnd, &ps);
            return 0;
        }
        }
        return DefWindowProc(hwnd, msg, wp, lp);
    }
    static LRESULT CALLBACK proc(HWND h, UINT msg, WPARAM wp, LPARAM lp) {
        auto self = (Window *)GetWindowLongPtr(h, GWLP_USERDATA);
        if (!self)
            return DefWindowProc(h, msg, wp, lp);
        try {
            return self->message(msg, wp, lp);
        } catch (...) {
            self->error = self->done = true;
            return 0;
        }
    }
    void create(HINSTANCE instance) {
        WNDCLASS cls{};
        cls.hInstance = instance;
        cls.lpfnWndProc = proc;
        cls.lpszClassName = L"CatCursor.Settings";
        cls.hIcon = LoadIcon(instance, MAKEINTRESOURCE(101));
        cls.hCursor = LoadCursor(nullptr, IDC_ARROW);
        check(RegisterClass(&cls) != 0);
        UINT dpi = GetDpiForSystem();
        RECT area{};
        SystemParametersInfo(SPI_GETWORKAREA, 0, &area, 0);
        float k = std::min(
            {dpi / 96.f, (area.right - area.left - 30) / 953.f, (area.bottom - area.top - 66) / 640.f});
        RECT r{0, 0, LONG(953 * k), LONG(640 * k)};
        AdjustWindowRectExForDpi(&r, WS_OVERLAPPEDWINDOW, FALSE, 0, dpi);
        int w = r.right - r.left, h = r.bottom - r.top;
        hwnd = CreateWindowEx(WS_EX_ACCEPTFILES, cls.lpszClassName, L"Cat cursor", WS_OVERLAPPEDWINDOW,
                              (area.left + area.right - w) / 2, (area.top + area.bottom - h) / 2, w, h,
                              nullptr, nullptr, instance, nullptr);
        check(hwnd != nullptr);
        SetWindowLongPtr(hwnd, GWLP_USERDATA, (LONG_PTR)this);
        GetClientRect(hwnd, &r);
        layout(r.right, r.bottom);
    }
    void run(Shared &data, HINSTANCE instance, bool show) {
        shared = &data;
        create(instance);
        updateRate();
        data.window = hwnd;
        sync();
        scheduleUpdate();
        if (show)
            PostMessage(hwnd, reopen, 0, 0);
        bool initialized = false;
        struct FrameTimer {
            HANDLE handle = CreateWaitableTimerEx(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION,
                                                  TIMER_ALL_ACCESS);
            ~FrameTimer() {
                if (handle)
                    CloseHandle(handle);
            }
        } tick;
        while (!done && !data.stopping) {
            MSG msg;
            for (int i = 0; i < 64 && PeekMessage(&msg, nullptr, 0, 0, PM_REMOVE); i++) {
                TranslateMessage(&msg);
                DispatchMessage(&msg);
            }
            if (done)
                break;
            DWORD delay = INFINITE;
            if (IsWindowVisible(hwnd) && !IsIconic(hwnd)) {
                if (!initialized) {
                    init(true);
                    initialized = true;
                }
                delay = paintFrame();
            }
            DWORD count = 0;
            if (tick.handle && delay > 0 && delay != INFINITE) {
                LARGE_INTEGER due;
                due.QuadPart = -std::max(1LL, (long long)ceil((deadline - now()) * 1e7));
                if (SetWaitableTimer(tick.handle, &due, 0, nullptr, nullptr, FALSE)) {
                    count = 1;
                    delay = INFINITE;
                }
            }
            check(MsgWaitForMultipleObjectsEx(count, count ? &tick.handle : nullptr, delay, QS_ALLINPUT,
                                              MWMO_INPUTAVAILABLE) != WAIT_FAILED);
        }
        data.window = nullptr;
        DestroyWindow(hwnd);
        check(!error);
    }
};
} // namespace ui
