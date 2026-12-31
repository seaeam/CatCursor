#pragma once
#include "controls.h"
#include "update_package.h"
namespace ui {
struct SettingsView : Controls {
    enum class Phase { Idle, Checking, Current, Available, Downloading, Installing, CheckFailed, InstallFailed };
    Phase phase = Phase::Idle;
    updates::Package package;
    bool canInstall() const { return phase == Phase::Available || phase == Phase::InstallFailed; }
    bool updating() const {
        return phase == Phase::Checking || phase == Phase::Downloading || phase == Phase::Installing;
    }
    Surface background, frame, hero, baseLayer, drawerPaper;
    // Cache non-moving parts as separate, DPI-native layers. A spring moves
    // the drawer and action strip by copying pixels, without redoing text,
    // path clipping, or shadows on each refresh.
    struct Part {
        Surface surface;
        std::vector<Hit> hits;
        Overlays overlays;
        bool valid = false;
        bool waiting = false;
        unsigned revision = 0;
        int hover = -1, pressed = -1, focus = -1;
    };
    Part top, strip, info, card;
    struct PetCell {
        int pet;
        float x, y;
    };
    std::vector<PetCell> lifting;
    Surface liveCard, previousCard;
    static RectF cardBounds() { return {589, 74, 358, 560}; }
    bool controlsDirty = false;
    // Fade from the frame actually on screen, also on rapid reversals.
    int transitionTop = 0;
    Spring incoming;
    void transition(int topY) {
        if (snapshot || reduced || progress < .99f || !liveCard.w ||
            liveCard.w != int(ceilf(cardBounds().Width * scale)) ||
            liveCard.h != int(ceilf(cardBounds().Height * scale))) {
            transitionTop = 0;
            return;
        }
        previousCard.resize(liveCard.w, liveCard.h);
        memcpy(previousCard.pixels, liveCard.pixels, 4 * liveCard.w * liveCard.h);
        incoming = {};
        transitionTop = topY;
    }
    void invalidate() {
        top.valid = strip.valid = info.valid = card.valid = false;
        dirty = true;
    }
    void place(Surface &dest, const Surface &src, int x, int y, float alpha = 1) {
        unsigned weight = unsigned(std::round(std::clamp(alpha, 0.f, 1.f) * 256));
        if (!weight)
            return;
        int left = std::max(x, int(ceilf(ox + 6 * scale))),
            right = std::min(x + src.w, int(ox + 947 * scale));
        int bottom = std::min(y + src.h, int(oy + 634 * scale));
        if (right <= left)
            return;
        for (int j = std::max(y, 0); j < bottom; j++) {
            float edge = std::max(0.f, fabsf((j + .5f - oy) / scale - 320) - 292);
            float inset = edge > 0 ? 28 - sqrtf(std::max(0.f, 484 - edge * edge)) : 6;
            int l = std::max(left, int(ceilf(ox + inset * scale))),
                r = std::min(right, int(ox + (953 - inset) * scale));
            if (r <= l)
                continue;
            auto out = reinterpret_cast<DWORD *>(dest.pixels) + j * dest.w + l;
            auto in = reinterpret_cast<const DWORD *>(src.pixels) + (j - y) * src.w + l - x;
            if (weight == 256)
                memcpy(out, in, 4 * (r - l));
            else
                for (int i = 0; i < r - l; ++i)
                    out[i] = mixPixel(out[i], in[i], weight);
        }
    }
    template <class F> void part(Part &part, RectF bounds, float dx, F draw) {
        auto &layer = part.surface;
        auto relevant = [&](int id) {
            if (id)
                for (const auto &h : part.hits)
                    if (h.id == id)
                        return id;
            return 0;
        };
        if (!part.valid || part.hover != relevant(hover) || part.pressed != relevant(pressed) ||
            part.focus != relevant(focus) ||
            (part.waiting && part.revision != preview.thumbnailRevision())) {
            bool moving = animating, waiting = pending;
            animating = pending = false;
            // Take the revision before drawing. A thumbnail could finish
            // between its first lookup and the end of this layer.
            if (preview.active())
                part.revision = preview.thumbnailRevision();
            int w = int(ceilf(scale * bounds.Width)), h = int(ceilf(scale * bounds.Height));
            layer.resize(w, h);
            g = layer.canvas.get();
            g->ResetTransform();
            g->ScaleTransform(scale, scale);
            g->TranslateTransform(-bounds.X, -bounds.Y);
            g->SetInterpolationMode(InterpolationModeHighQualityBicubic);
            if (&part == &card) {
                controlsDirty = true;
                lifting.clear();
                if (drawerPaper.w != w || drawerPaper.h != h) {
                    drawerPaper.resize(w, h);
                    // Soft contact shadow evaluated once per window size.
                    auto pixel = (DWORD *)drawerPaper.pixels;
                    for (int j = 0; j < h; j++)
                        for (int i = 0; i < w; i++) {
                            float ax = fabsf((i + .5f) / scale + bounds.X - 770.5f) - 133.5f;
                            float ay = fabsf((j + .5f) / scale + bounds.Y - 360.5f) - 239.5f;
                            float a = std::max(ax, 0.f), b = std::max(ay, 0.f);
                            float d = std::max(0.f, sqrtf(a * a + b * b) - 19);
                            float v = std::clamp(1 - d / 30, 0.f, 1.f);
                            *pixel++ = 0xff000000u | DWORD(234 - 28 * v * v * (3 - 2 * v)) * 0x10101;
                        }
                    g = drawerPaper.canvas.get();
                    g->ResetTransform();
                    g->ScaleTransform(scale, scale);
                    g->TranslateTransform(-bounds.X, -bounds.Y);
                    box({609, 84, 323, 535}, 28, paper, 255, 1, 0xdcdcdc);
                    drawerPaper.flush();
                    g = layer.canvas.get();
                }
                memcpy(layer.pixels, drawerPaper.pixels, 4 * w * h);
            } else
                g->Clear(ink(gray));
            size_t n = hits.size();
            part.overlays.controls.clear();
            part.overlays.segments.clear();
            collecting = &part.overlays;
            draw();
            collecting = nullptr;
            layer.flush();
            part.hits.assign(hits.begin() + n, hits.end());
            hits.resize(n);
            part.hover = relevant(hover);
            part.pressed = relevant(pressed);
            part.focus = relevant(focus);
            part.waiting = pending && preview.active();
            part.valid = !animating && (!pending || part.waiting);
            animating |= moving;
            pending |= waiting;
            g = background.canvas.get();
        }
        pending |= part.waiting;
        for (auto h : part.hits) {
            h.rect.X += dx;
            hits.push_back(h);
        }
        if (&part == &card)
            return; // Composite the drawer above the moving preview.
        bool welcome = &part == &info;
        place(background, layer, int(roundf(ox + (bounds.X + dx) * scale)),
              int(roundf(oy + bounds.Y * scale)), welcome ? 1 - progress : 1);
        if (welcome) {
            auto state = g->Save();
            g->TranslateTransform(dx, 0);
            for (auto o : part.overlays.controls)
                toggle(o.id, o.x, o.y, o.on, o.big, 1 - progress);
            g->Restore(state);
        }
    }

    // Controls live above cached text and thumbnails. Only this card needs
    // compositing while a switch, segment or slider is in motion.
    void composeCard() {
        auto &layer = card.surface;
        liveCard.resize(layer.w, layer.h);
        memcpy(liveCard.pixels, layer.pixels, 4 * layer.w * layer.h);
        g = liveCard.canvas.get();
        g->ResetTransform();
        g->ScaleTransform(scale, scale);
        g->TranslateTransform(-cardBounds().X, -cardBounds().Y);
        animating = false;
        // Only the newly selected and deselected cells move. Keep the
        // stationary thumbnails in the card at their original resolution.
        bool missing = false;
        if (!lifting.empty()) {
            auto state = g->Save();
            g->SetInterpolationMode(InterpolationModeHighQualityBicubic);
            clipTop = 211;
            clipPage();
            bool waiting = pending;
            pending = false;
            for (const auto &cell : lifting)
                petCell(cell);
            missing = pending;
            pending = waiting;
            offsetY = clipTop = 0;
            g->Restore(state);
        }
        for (const auto &s : card.overlays.segments)
            if (!s.clip)
                segment(s.first, s.index, s.rect, s.names);
        auto state = g->Save();
        float clip = lastDrawer == States ? 159.f : 211.f;
        g->SetClip(RectF(624, clip, 293, 617 - clip), CombineModeIntersect);
        for (const auto &s : card.overlays.segments)
            if (s.clip)
                segment(s.first, s.index, s.rect, s.names);
        for (auto o : card.overlays.controls) {
            if (isSlider(o.id))
                track(o.id, o.y);
            else
                toggle(o.id, o.x, o.y, o.on, o.big);
        }
        g->Restore(state);
        liveCard.flush();
        if (transitionTop) {
            float t = float(incoming.step(1, reduced || snapshot ? -1 : dt, slide));
            if (t >= 1)
                transitionTop = 0;
            else {
                animating = true;
                // macOS inserts the new page 12 points below its resting
                // position. Work bottom-up to avoid a second temporary copy.
                int w = layer.w;
                int top = int((transitionTop - cardBounds().Y) * scale);
                int dy = int(std::round(12 * (1 - t) * scale));
                unsigned weight = unsigned(std::round(t * 256));
                for (int y = int(542 * scale); y >= top; --y) {
                    auto out = reinterpret_cast<DWORD *>(liveCard.pixels) + w * y;
                    auto old = reinterpret_cast<DWORD *>(previousCard.pixels) + w * y;
                    for (int x = int(40 * scale); x < int(323 * scale); ++x) {
                        DWORD pixel = y < top + dy ? 0xff000000u | paper : out[x - dy * w];
                        out[x] = mixPixel(old[x], pixel, weight);
                    }
                }
            }
        }
        controlsDirty = animating || missing;
    }

    bool expanded = false;
    int drawer = 0, lastDrawer = 0, tab = 0, family = 0, playing = -1;
    double started = 0, lastTick = 0;
    bool wakingFromSleep = false;
    PointF restPointer{};
    unsigned presented = 0;
    int displayedOpacity = -1;
    float center = 649, maxScroll = 0, scrollTarget = 0, scrollPos = 0, progress = 0;
    bool dirty = true;
    Gaze gaze;
    void open(int id) {
        preview.clear();
        top.valid = card.valid = false;
        if (drawer && id && drawer != id)
            transition(96);
        else
            transitionTop = 0;
        drawer = drawer == id ? None : id;
        if (drawer)
            lastDrawer = drawer;
        if (drawer == Pets) {
            expanded = false;
            family = familyOf(cfg.pet);
        }
        if (drawer == Settings)
            tab = 0;
        resetScroll();
    }
    void resetScroll() {
        card.valid = false;
        scrollPos = scrollTarget = maxScroll = 0;
        springs.erase(-2);
        dirty = true;
        focus = 0;
    }
    void header() {
        image(*g, *brand, {23.5f, 22.5f, 47, 47});
        label(tr(L"猫猫光标", L"Cat cursor"), 73, 46, 350, 20, true);
        pill(States, {710, 20, 98, 43}, tr(L"全部动作", L"All states"));
        hit(Settings, {813, 17, 48, 48});
        float rotation = spring(5000, drawer == Settings ? 1.f : 0.f, drawerCurve);
        if (rotation > 0 || hover == Settings) {
            oval(837, 41, 48, 48, mix(paper, gold, std::clamp(rotation, 0.f, 1.f)));
            oval(837, 41, 43, 43, paper);
        }
        PointF points[32];
        for (int i = 0; i < 32; i++) {
            float angle = (i - .5f) * .19634954f + rotation * .78539816f, r = i % 4 < 2 ? 10.6f : 8.2f;
            points[i] = {837 + r * std::cos(angle), 41 + r * std::sin(angle)};
        }
        Pen pen(ink(black), 2);
        pen.SetLineJoin(LineJoinRound);
        g->DrawPolygon(&pen, points, 32);
        g->DrawEllipse(&pen, 833.6f, 37.6f, 6.8f, 6.8f);
        if (canInstall())
            oval(851, 27, 10, 10, gold);
        hit(Avatar, {870, 11, 60, 60});
        oval(900, 41, 60, 60, gold);
        oval(900, 41, 55, 55, paper);
        auto state = g->Save();
        GraphicsPath circle;
        circle.AddEllipse(872.5f, 13.5f, 55.f, 55.f);
        g->SetClip(&circle, CombineModeIntersect);
        picture(cfg.pet, 3, 900, 41, .83f, true);
        g->Restore(state);
    }
    void welcome() {
        int kind = familyOf(cfg.pet);
        wstring name = cfg.name(cfg.pet);
        if (!cfg.zh)
            name[0] = towlower(name[0]);
        wstring title = kind == 0   ? tr(L"你的光标是一只猫", L"Your pointer is a cat")
                        : kind == 1 ? tr(L"你的光标是一只狗", L"Your pointer is a dog")
                                    : wstring(tr(L"你的光标是", wcschr(L"aeiou", name[0])
                                          ? L"Your pointer is an " : L"Your pointer is a ")) + name;
        label(cfg.paused ? tr(L"宠物光标已暂停", L"Your pet is paused") : title, 30, 104, 356, 28, true);
        wstring tip = cfg.pointer == Paw
                          ? tr(L"爪印中心就是点击位置。", L"The paw marks the exact spot you click. ")
                      : cfg.pointer == Arrow
                          ? tr(L"宠物会跟着系统指针移动。", L"Your pet follows your system pointer. ")
                          : tr(L"圆点中心就是点击位置。", L"The dot marks the exact spot you click. ");
        tip += tr(L"点击右上角的头像，可以更换宠物、调整毛色和大小。",
                  L"To change the animal, its colour or its size, click the picture at the top right.");
        float y = cfg.zh ? 197.f : 219.f;
        label(tip, 30, cfg.zh ? 152.f : 163.f, 320, 15.4f, false, muted, false, cfg.zh ? 58.f : 88.f);
        box({30, y, 314, 73}, 24, paper);
        hit(Enable, {30, y, 314, 73});
        label(wstring(cfg.name(cfg.pet)) + tr(L"光标", L" cursor"), 48, y + 26, 208, 16.5f, true);
        label(cfg.paused ? tr(L"已暂停，使用系统指针", L"Off, using your pointer")
              : (cfg.pointer >= Arrow || GetSystemMetrics(SM_REMOTESESSION))
                  ? tr(L"已开启，跟随系统指针", L"On, beside your pointer")
                  : tr(L"已开启，替代系统指针", L"On, in place of your pointer"),
              48, y + 48, 208, 13.5f, false, muted);
        toggle(Enable, 326, y + 36.5f, !cfg.paused, true);
        label(cfg.icon ? tr(L"关闭窗口后，宠物会继续在桌面活动。点击托盘的睡猫图标，可以重新打开设置。",
                            L"Close this window and your pet keeps going. The icon near the clock brings "
                            L"this window back.")
                       : tr(L"托盘图标已隐藏。重新打开「猫猫光标」即可返回设置。",
                            L"The tray icon is hidden. Reopen Cat cursor to return here."),
              30, 557, 319, 13.5f, false, muted, false, 60);
        hit(Quit, {30, 579, 140, 32});
        label(tr(L"退出猫猫光标", L"Quit Cat cursor"), 30, 594, 143, 13.5f, true,
              hover == Quit ? muted : black);
    }
    void poses() {
        const wchar_t *titles[] = {tr(L"移动", L"Move"),   tr(L"点击", L"Click"),
                                   tr(L"滚动", L"Scroll"), tr(L"摇晃", L"Shake"),
                                   tr(L"休息", L"Rest"),   tr(L"音量键", L"Volume keys")};
        for (int i = 0; i < 6; i++) {
            float x = center + 191 * (i % 3 - 1), y = 465.f + 90 * (i / 3);
            hit(Tile + i, {x - 70, y - 28, 140, 74});
            float t = spring(4000 + i, hover == Tile + i ? .9f : 0.f, press);
            picture(cfg.pet, actions[i], x, y - t * 4);
            label(titles[i], x - 69, y + 36, 138, 14.5f, true, black, true);
        }
    }
    void cursorPage() {
        label(tr(L"标记鼠标点击的准确位置", L"Marks the exact spot you click"), 633, 228, 275, 13.5f, false,
              muted);
        // The second description takes two lines in English and one in Chinese.
        float gap = cfg.zh ? 18.f : 0.f;
        box({633, 249, 275, 233 - gap}, 20, gray);
        row(Front, 249, 66, tr(L"始终置顶", L"Always in front"),
            tr(L"宠物不会挡住点击标记", L"Your animal never covers it"), cfg.front);
        divider(315);
        row(Everywhere, 315, 82 - gap, tr(L"始终显示", L"Show everywhere"),
            tr(L"输入文字时也显示点击标记", L"Also over text fields, beside the text cursor"),
            cfg.everywhere);
        divider(397 - gap);
        row(Captures, 397 - gap, 85, tr(L"截图时显示宠物光标", L"Show pet in screenshots"),
            cfg.captureFailed
                ? tr(L"系统未能应用此设置。可先暂停宠物再截图。", L"Windows couldn't apply this. Pause the pet to hide it.")
                : tr(L"包括点击标记和毛线球。部分截图工具可能忽略此设置。",
                     L"Includes the marker and yarn. Some tools may ignore this."),
            cfg.captures);
        box({633, 494 - gap, 275, 144}, 20, gray);
        const wchar_t *names[] = {tr(L"爪印", L"Paw print"), tr(L"圆点", L"Dot"),
                                  tr(L"系统指针", L"Your own")};
        for (int i = 0; i < 3; i++) {
            float x = 641.f + 89 * i;
            bool selected = (cfg.pointer == Both ? Dot : cfg.pointer) == i;
            hit(Pointer + i, {x, 510 - gap, 81, 112});
            box({x, 510 - gap, 81, 112}, 14, selected ? gold : paper);
            box({x + 4, 514 - gap, 73, 71}, 11, paper);
            marker(*g, i, black, x + 40.5f, 549 - gap, i == Dot ? 14.f : 50.f, false);
            label(names[i], x + 3, 603 - gap, 75, 13.4f, selected, black, true);
        }
        maxScroll = 43 - gap;
        if (cfg.pointer == Dot || cfg.pointer == Both) {
            box({633, 650 - gap, 275, 72}, 20, gray);
            row(Keep, 650 - gap, 72, tr(L"保留系统指针", L"Keep system pointer"),
                tr(L"同时显示圆点和系统指针", L"Show the dot alongside it"), cfg.pointer == Both);
            maxScroll += 84;
        }
    }
    void actionsPage() {
        float gap = cfg.zh ? 18.f : 0.f;
        box({633, 218, 275, 279 - gap}, 20, gray);
        row(Clicks, 218, 66, tr(L"点击时伸爪", L"Click"),
            tr(L"左右键分别使用不同的爪子", L"Tap with the left or right paw"), cfg.clicks);
        divider(284);
        row(Scroll, 284, 64, tr(L"滚动时翻滚", L"Scroll"),
            tr(L"跟随滚轮或触控板的滚动", L"Roll with the wheel or trackpad"), cfg.scroll);
        divider(348);
        row(Yarn, 348, 64, tr(L"拖动时推毛线球", L"Push yarn"),
            tr(L"松开鼠标后，毛线球会滚开", L"Push a ball of yarn as you drag"), cfg.yarn);
        divider(412);
        row(VolumeKeys, 412, 85 - gap, tr(L"响应音量键", L"Volume keys"),
            tr(L"调节系统音量时显示叫声气泡", L"Call out when the volume changes"), cfg.reactVolume);
        box({633, 509 - gap, 275, 51}, 24, gray);
        hit(All, {633, 509 - gap, 275, 51});
        label(tr(L"预览全部动作", L"Preview all states"), 649, 534 - gap, 220, 14, true);
        line(884, 529 - gap, 890, 535 - gap, 1.5f);
        line(890, 535 - gap, 884, 541 - gap, 1.5f);
    }
    float updateRows() {
        const bool failed = phase == Phase::InstallFailed || phase == Phase::CheckFailed;
        float extra = failed ? 30.f : 0.f;
        box({633, 492, 275, 198 + extra}, 20, gray);
        label(tr(L"软件更新", L"Software update"), 649, 516, 115, 14.5f);
        wstring detail = L"v" + updates::current();
        const wchar_t *button = tr(L"检查更新", L"Check now");
        if (canInstall() || phase == Phase::Downloading || phase == Phase::Installing)
            detail += L" → v" + package.tag;
        switch (phase) {
        case Phase::Current:
            detail += tr(L" · 已是最新", L" · Up to date");
            break;
        case Phase::Checking:
            button = tr(L"检查中…", L"Checking…");
            break;
        case Phase::Available:
            button = tr(L"立即更新", L"Update now");
            break;
        case Phase::Downloading:
            button = tr(L"下载中…", L"Downloading…");
            break;
        case Phase::Installing:
            button = tr(L"安装中…", L"Installing…");
            break;
        case Phase::CheckFailed:
        case Phase::InstallFailed:
            detail = canInstall() ? tr(L"更新失败", L"Update failed") : tr(L"检查失败", L"Check failed");
            button = tr(L"重试", L"Retry");
            hit(DownloadManually, {649, 556, 242, 28});
            label(tr(L"前往发布页手动下载 ↗", L"Download from GitHub ↗"), 649, 567, 242, 12.5f, true);
            break;
        default: break;
        }
        label(detail, 649, 538, 136.f, 12.5f, false, muted);
        float width = cfg.zh ? 92.f : 102.f;
        pill(UpdateNow, {892 - width, 508, width, 36}, button, 13, canInstall() ? gold : paper);
        divider(560 + extra);
        row(AutoCheck, 560 + extra, 64, tr(L"自动检查更新", L"Check automatically"),
            tr(L"每天后台检查一次", L"Check once a day"), cfg.checkUpdates);
        divider(624 + extra);
        row(AutoInstall, 624 + extra, 66, tr(L"自动安装更新", L"Install automatically"),
            tr(L"发现新版后自动下载并重启", L"Download and restart the app"), cfg.installUpdates);
        return 210 + extra;
    }
    void generalPage() {
        box({633, 218, 275, 262}, 20, gray);
        row(Sounds, 218, 66, tr(L"动物音效", L"Sounds"),
            tr(L"播放宠物的叫声和互动音效", L"The noises your animal makes"), cfg.sounds);
        slider(Volume, 294, tr(L"音量", L"Volume"));
        divider(347);
        row(Startup, 347, 64, tr(L"登录时启动", L"Start with Windows"),
            tr(L"登录 Windows 时自动打开", L"Opens when you sign in"), cfg.startup);
        divider(411);
        label(tr(L"快捷键", L"Hotkey"), 649, 434, 125, 14.5f);
        label(tr(L"开启或暂停宠物光标", L"Turns it on and off"), 649, 456, 126, 12.4f, false, muted);
        const wchar_t *names[] = {L"Alt + Shift + C", L"Alt + Shift + P", L"Alt + Shift + K",
                                  tr(L"关闭", L"Off")};
        pill(Hotkey, {784, 426, 108, 36},
             cfg.keyUnavailable ? tr(L"不可用", L"Unavailable") : names[cfg.hotkey], 13);
        float dy = updateRows();
        box({633, 492 + dy, 275, 60}, 20, gray);
        label(tr(L"界面语言", L"Language"), 649, 522 + dy, 90, 14.5f);
        segment(Lang, !cfg.zh, {742, 501 + dy, 158, 42}, {L"中文", L"English"});
        box({633, 564 + dy, 275, 150}, 20, gray);
        row(Power, 564 + dy, 68, tr(L"低占用模式", L"Low power mode"),
            tr(L"最高 60 帧，睡着后降至 10 帧", L"Limit to 60 FPS, 10 while asleep"), cfg.lowPower);
        divider(632 + dy);
        row(Icon, 632 + dy, 82, tr(L"显示托盘图标", L"Show tray icon"),
            tr(L"隐藏后重新打开应用即可返回设置", L"Reopen the app if the icon is hidden"), cfg.icon);
        maxScroll = 117 + dy;
    }
    const wchar_t *drawerName(int i) const {
        return i == 0 ? tr(L"短毛猫", L"Shorthair") : i == 2 ? tr(L"小狗", L"Dog") : cfg.name(i);
    }
    void petCell(PetCell cell) {
        auto [i, x, y] = cell;
        bool chosen = i == cfg.pet;
        float lift = spring(Pet + i, chosen ? 1.f : 0.f);
        oval(x, y + 22, 77, 23,
             mix(gray, gold, std::clamp(lift, 0.f, 1.f)));
        picture(i, 3, x + 4, y + 2 - 3 * lift, .57f);
        const wstring name = drawerName(i);
        const auto space = name.find(L' ');
        float textY = y + 44;
        if (name.size() > 12 && space != wstring::npos) {
            label(name.substr(0, space), x - 46, textY, 92, 12.6f, chosen, black, true);
            label(name.substr(space + 1), x - 46, textY + 14, 92, 12.6f, chosen, black, true);
        } else
            label(name, x - 46, textY, 92, 12.6f, chosen, black, true);
    }
    void swatch(float x, float y, float side, int color) {
        if (color >= 0) {
            oval(x, y, side, side, color);
        } else {
            constexpr int spectrum[] = {0xec285e, 0xf75322, 0xecc32a, 0x20c680, 0x1ca5ef, 0x613cfa, 0xec285e};
            for (int k = 0; k < 72; k++) {
                SolidBrush b(ink(mix(spectrum[k / 12], spectrum[k / 12 + 1], (k % 12) / 12.f)));
                g->FillPie(&b, x - side / 2, y - side / 2, side, side, float(k * 5 - 55), 7.f);
            }
        }
        Pen pen(ink(black, 34), 1.2f);
        g->DrawEllipse(&pen, x - side / 2, y - side / 2, side, side);
    }
    void choice(int id, float x, float y, float w, const wchar_t *text, int rgb, bool selected) {
        RectF bounds{x, y, w, 39};
        if (selected || hover == id || id == CustomStripe)
            box(bounds, 19.5f, selected ? gold : hover == id ? 0xe0e0de : paper);
        swatch(x + 20.5f, y + 19.5f, 25, rgb);
        label(text, x + 41, y + 19.5f, w - 47, 13, selected);
        hit(id, bounds);
    }
    float coatOptions(float y) {
        auto palette = cfg.swatches();
        bool custom = true;
        for (int i = 0; i < 6; ++i) {
            auto &o = palette[i];
            bool selected = _wcsicmp(o.hex, cfg.tint().c_str()) == 0;
            custom &= !selected;
            int rgb = *o.hex ? int(wcstol(o.hex + 1, nullptr, 16)) : cfg.baseFur();
            choice(Fur + i, 633.f + 141.5f * (i % 2), y + 32 + 44 * (i / 2), 133.5f,
                   tr(o.zh, o.en), rgb, selected);
        }
        label(wstring(drawerName(cfg.pet)) + tr(L"配色", L" colours"), 633, y + 13.5f, 184, 15, true);
        RectF r{825, y, 83, 27};
        box(r, 13.5f, custom ? gold : gray);
        swatch(842, y + 13.5f, 17, custom ? cfg.rgb() : -1);
        label(tr(L"自定义", L"Custom"), 856, y + 13.5f, 46, 12, custom);
        hit(Custom, r);
        y += 171;
        if (cfg.isCat()) {
            auto mode = cfg.stripeMode();
            bool on = mode != L"off", match = mode == L"auto";
            float height = on ? 95.f : 47.f;
            box({633, y, 275, height}, 18, gray);
            hit(Stripes, {633, y, 275, 47});
            label(tr(L"条纹", L"Stripes"), 650, y + 23.5f, 180, 14.5f);
            toggle(Stripes, 891, y + 23.5f, on);
            if (on) {
                choice(AutoStripe, 643, y + 46, 124.5f, tr(L"随毛色", L"Match fur"),
                       cfg.tint().empty() ? cfg.baseFur() : cfg.rgb(), match);
                choice(CustomStripe, 773.5f, y + 46, 124.5f, tr(L"自定义", L"Custom"),
                       match ? -1 : int(wcstol(mode.c_str() + 1, nullptr, 16)), !match);
            }
            y += height + 12;
        }
        return y;
    }
    void petsPage() {
        std::vector<int> choices;
        for (int i = 0; i < int(std::size(animals)); ++i)
            if (familyOf(i) == family)
                choices.push_back(i);
        int count = int(choices.size());
        // Keep the selected animal in view after collapsing a long list.
        if (!expanded && count > 3) {
            choices.resize(3);
            if (family == familyOf(cfg.pet) && choices[0] != cfg.pet && choices[1] != cfg.pet)
                choices[2] = cfg.pet;
        }
        int n = 0;
        for (int i : choices) {
            float x = 671.5f + 98.8f * (n % 3), y = 247.f + 99 * (n / 3);
            hit(Pet + i, {x - 45, y - 34, 90, 98});
            auto it = springs.find(Pet + i);
            if (!snapshot && !reduced && it != springs.end() &&
                (it->second.x != (i == cfg.pet ? 1. : 0.) || it->second.v))
                lifting.push_back({i, x, y});
            else
                petCell({i, x, y});
            ++n;
        }
        float y = 313.f + 99 * ((n - 1) / 3);
        if (count > 3) {
            wstring text = expanded ? tr(L"收起", L"Show less")
                                    : tr(L"查看全部 ", L"Show all ") + std::to_wstring(count) + tr(L" 只", L"");
            RectF bounds{712, y, 117, 25};
            box(bounds, 12.5f, hover == ExpandPets ? 0xdfdfdd : gray);
            label(text, 716, y + 12.5f, 83, 12, true, black, true);
            float tip = expanded ? -1.7f : 1.7f;
            line(804, y + 12 - tip, 808, y + 12 + tip, 1.5f);
            line(808, y + 12 + tip, 812, y + 12 - tip, 1.5f);
            hit(ExpandPets, bounds);
            y += 27;
        }
        y = coatOptions(y + 12) + 15;
        label(tr(L"大小", L"Size"), 633, y, 180, 15, true);
        picture(cfg.pet, 3, 649, y + 34, .28f);
        picture(cfg.pet, 3, 882, y + 39, .55f);
        hit(PetSize, {sizeTrack.left, y + 19, sizeTrack.width, 40});
        if (collecting)
            collecting->controls.push_back({PetSize, 670, y + offsetY, clipTop, false, false});
        else
            track(PetSize, y);
        y += 78;
        box({633, y, 275, 69}, 20, gray);
        row(Shading, y, 69, tr(L"光影", L"Shading"), tr(L"柔和的高光和阴影", L"Soft light and shadow"),
            cfg.shading);
        box({633, y + 81, 275, 85}, 20, gray);
        slider(Opacity, y + 106, tr(L"不透明度", L"Opacity"));
        box({633, y + 178, 275, 59}, 20, gray);
        label(tr(L"拖入 .catcursor 文件", L"Drop a .catcursor file here"), 649, y + 208, 169, 13.6f);
        pill(Import, {823, y + 189, 73, 36}, tr(L"添加文件", L"Add file"), 13);
        pill(Export, {633, y + 249, 275, 43}, tr(L"导出宠物文件", L"Export pet file"), 14, gray);
        maxScroll = y + 292 + 24 - 619;
    }
    void statesPage() {
        for (int i = 0; i < 16; i++) {
            float x = 633.f + 94.8f * (i % 3), y = 175.f + 92 * (i / 3);
            hit(ActionId + i, {x, y, 85, 84});
            box({x, y, 85, 84}, 16, i == playing ? gold : hover == ActionId + i ? 0xe1e1df : gray);
            picture(cfg.pet, i, x + 42.5f, y + 30, .48f);
            label(cfg.zh ? clips[i].zh : englishClips[i], x + 3, y + 68, 79, 12.3f, true, black, true);
        }
        maxScroll = 124;
    }
    void clipPage() {
        GraphicsPath p;
        rounded(p, {609, 84, 323, 535}, 28);
        g->SetClip(&p, CombineModeIntersect);
        g->SetClip(RectF(624, clipTop, 293, 619 - clipTop), CombineModeIntersect);
        offsetY = -scrollPos;
        g->TranslateTransform(0, offsetY);
    }
    void panel(int id) {
        label(id == Pets     ? tr(L"选择你的宠物", L"Choose your animal")
              : id == States ? tr(L"全部动作", L"All states")
                             : tr(L"设置", L"Settings"),
              633, 121, 237, 19.5f, true);
        hit(Close, {877, 104, 36, 36});
        line(889, 116, 901, 128, 2.4f);
        line(901, 116, 889, 128, 2.4f);
        if (id == Settings)
            segment(Tab, tab, {633, 159, 275, 43},
                    {tr(L"指针", L"Cursor"), tr(L"动作", L"Actions"), tr(L"通用", L"General")});
        if (id == Pets) {
            std::vector<const wchar_t *> names;
            for (const auto &label : families)
                names.push_back(tr(label.zh, label.en));
            segment(Group, family, {633, 159, 275, 43}, names);
        }
        auto state = g->Save();
        clipTop = id == States ? 159.f : 211.f;
        scrollPos = spring(-2, scrollTarget, {.32, .87});
        clipPage();
        maxScroll = 0;
        if (id == States)
            statesPage();
        else if (id == Pets)
            petsPage();
        else if (tab == 0)
            cursorPage();
        else if (tab == 1)
            actionsPage();
        else
            generalPage();
        scrollTarget = std::min(scrollTarget, maxScroll);
        offsetY = clipTop = 0;
        g->Restore(state);
        if (maxScroll > 0 && (id == Pets || std::abs(scrollPos - scrollTarget) > .1f)) {
            const float length = 370 * 370 / (370 + maxScroll);
            const float y = 221 + std::clamp(scrollPos / maxScroll, 0.f, 1.f) * (370 - length);
            box({920, y, 3, length}, 1.5f, 0xcacac8);
        }
    }
    void layout(int w, int h) {
        transitionTop = 0;
        frame.resize(w, h);
        background.resize(w, h);
        scale = std::min(w / 953.f, h / 640.f);
        ox = (w - 953 * scale) / 2;
        oy = (h - 640 * scale) / 2;
        invalidate();
        baseLayer.resize(w, h);
        g = baseLayer.canvas.get();
        g->ResetTransform();
        g->TranslateTransform(ox, oy);
        g->ScaleTransform(scale, scale);
        g->Clear(ink(gray));
        box({3, 3, 947, 634}, 25, gray, 255, 6, paper);
        baseLayer.flush();
        memcpy(frame.pixels, baseLayer.pixels, 4 * w * h);
    }
    void decorate() {
        g = background.canvas.get();
        offsetX = 0;
        hits.clear();
        pending = animating = false;
        budget = 2;
        memcpy(background.pixels, baseLayer.pixels, 4 * background.w * background.h);
        g->ResetTransform();
        g->TranslateTransform(ox, oy);
        g->ScaleTransform(scale, scale);
        part(top, {20, 10, 919, 63}, 0, [&] { header(); });
        progress = spring(-1, drawer ? 1.f : 0.f, drawerCurve);
        center = 649 - 345 * progress;
        if (progress < 1)
            part(info, {25, 80, 370, 532}, -58 * progress, [&] { welcome(); });
        oval(center, 305, 294, 110, gold);
        if (!cfg.front)
            stageMarker();
        float actual = center;
        center = 304;
        part(strip, {22, 410, 564, 207}, actual - center, [&] { poses(); });
        center = actual;
        offsetX = 0;
        if (lastDrawer && progress > 0) {
            float shift = 118 * (1 - progress);
            part(card, cardBounds(), shift, [&] { panel(lastDrawer); });
            offsetX = shift;
        }
        background.flush();
        dirty = animating || pending;
    }
    void stageMarker() {
        marker(*g, cfg.pointer, cfg.rgb(), center - 41.5f, cfg.pointer == Paw ? 316.f : 325.f,
               cfg.pointer == Paw     ? 50.f
               : cfg.pointer == Arrow ? 38.f
                                      : 18.5f);
    }
    RECT render(double time, PointF mouse) {
        dt = lastTick ? std::clamp(time - lastTick, .0001, .05) : .016;
        lastTick = time;
        if (playing == 6) {
            const double elapsed = time - started;
            if (elapsed <= .18)
                restPointer = mouse;
            else if (elapsed < clips[6].duration - .14 &&
                     (restPointer.X != mouse.X || restPointer.Y != mouse.Y)) {
                playing = 7;
                started = time;
                wakingFromSleep = true;
                card.valid = false;
                dirty = true;
            }
        }
        if (playing >= 0 && time - started >= clips[playing].duration) {
            playing = -1;
            card.valid = false;
            dirty = true;
        }
        bool full = dirty;
        if (dirty)
            decorate();
        // A moving drawer needs the same card at a different position.
        // Recompose it only if its content or controls changed.
        bool paintCard = (full || controlsDirty) && lastDrawer && progress > 0;
        if (paintCard && (controlsDirty || transitionTop))
            composeCard();
        else
            controlsDirty = false;
        bool frozen = snapshot || reduced || cfg.paused;
        int clip = playing < 0 ? 3 : playing;
        double phase = frozen ? .75 : floor(fmod(3 + time, 4.) * 30) / 120, weight = 1;
        if (playing >= 0) {
            double total = clips[clip].duration, elapsed = time - started;
            phase = std::clamp(elapsed / total, 0., 1.);
            // A wake following Rest already starts on the correct pose.
            double entry = wakingFromSleep && clip == 7 ? total : elapsed;
            double w = std::clamp(std::min(entry, total - elapsed) / std::min(.14, total * .18), 0., 1.);
            weight = w * w * (3 - 2 * w);
        }
        const int face = animals[cfg.pet].avatarY;
        float x = center + (cfg.pet == 10 ? 24 : 16);
        if (!frozen)
            gaze.follow(mouse.X - x + (face == 16 ? 0 : 12), 225 + (49 - face) * 1.2 - mouse.Y, dt);
        int ratio = std::clamp(int(ceil(scale)), 1, 4);
        auto quantize = [](double value) { return std::round(value * 128) / 128; };
        Shot shot{cfg.pet,
                  clip,
                  ratio,
                  cfg.shading,
                  cfg.style(cfg.pet),
                  phase,
                  progress,
                  weight,
                  quantize(gaze.x),
                  quantize(gaze.y),
                  quantize(gaze.hx),
                  quantize(gaze.hy),
                  !frozen};
        shot.settled = playing < 0 && !gaze.moving() && (progress == 0 || progress == 1);
        unsigned previous = presented;
        Frame latest{};
        Surface *sprite = &hero;
        if (preview.active()) {
            latest = preview.request(shot);
            sprite = latest.sprite.get();
            if (!sprite || latest.shot.pet != shot.pet ||
                latest.shot.shaded != shot.shaded || latest.shot.ratio != shot.ratio ||
                (frozen && latest.shot.clip != shot.clip)) {
                dirty = true;
                sprite = nullptr;
            } else {
                // Leave the old tint on screen until its replacement is ready.
                if (latest.shot.color != shot.color)
                    dirty = true;
                shot = latest.shot;
                presented = latest.serial;
            }
        } else
            shot.draw(vm, painter, hero);
        // A 120 Hz control animation can outpace the preview worker. Leave
        // its last image intact unless the pose or its opacity changed.
        bool samePose = preview.active() && !full && previous == presented && sprite &&
                        displayedOpacity == cfg.opacity;
        displayedOpacity = cfg.opacity;
        int w = shot.width(), h = shot.height(), base = shot.baseline();
        RECT rect{0, 0, frame.w, frame.h};
        if (!full)
            rect = {LONG(ox + (x - 182) * scale), LONG(oy + 54 * scale), LONG(ox + (x + 182) * scale + 1),
                    LONG(oy + 375 * scale + 1)};
        if (samePose)
            SetRectEmpty(&rect);
        else {
            for (int y = rect.top; y < rect.bottom; y++) {
                auto at = 4 * (y * frame.w + rect.left);
                memcpy(frame.pixels + at, background.pixels + at, 4 * (rect.right - rect.left));
            }
            g = frame.canvas.get();
            g->ResetTransform();
            g->TranslateTransform(ox, oy);
            g->ScaleTransform(scale, scale);
            g->SetInterpolationMode(InterpolationModeHighQualityBicubic);
            if (sprite)
                image(*g, *sprite->bitmap, {x - w / 2, 298.f - base, float(w), float(h)},
                      cfg.paused && playing < 0 ? .4f : cfg.opacity * .01f);
            if (cfg.front)
                stageMarker();
            frame.flush();
        }
        if (paintCard) {
            int left = int(roundf(ox + (cardBounds().X + offsetX) * scale));
            int top = int(roundf(oy + cardBounds().Y * scale));
            place(frame, liveCard, left, top, progress);
            if (!full) {
                if (samePose) {
                    rect.left = left;
                    rect.top = top;
                }
                rect.right = std::min<LONG>(frame.w, left + liveCard.w);
                rect.bottom = std::min<LONG>(frame.h, top + liveCard.h);
            }
        }
        return rect;
    }
};
} // namespace ui
