#pragma once
#include "preview.h"
#include "animation.h"
#include <map>
#include <tuple>
#include <shlwapi.h>
#include <wrl/client.h>

namespace ui {
using namespace draw;
constexpr int gray = 0xeaeaea, paper = 0xf6f6f4, gold = 0xeab63b, black = 0x080808, muted = 0x515151;
constexpr int actions[] = {1, 8, 15, 11, 6, 14};
enum Id {
    None,
    Pets,
    States,
    Settings,
    Avatar,
    Close,
    Enable,
    Quit,
    Front,
    Everywhere,
    Captures,
    Keep,
    Clicks,
    Scroll,
    Yarn,
    VolumeKeys,
    Sounds,
    Volume,
    Startup,
    Hotkey,
    Power,
    Icon,
    Shading,
    ExpandPets,
    Stripes,
    AutoStripe,
    CustomStripe,
    PetSize,
    Custom,
    Opacity,
    Import,
    Export,
    All,
    UpdateNow,
    AutoCheck,
    AutoInstall,
    DownloadManually,
    Tab = 40,
    Group = 50,
    Lang = 60,
    Fur = 70,
    Pointer = 80,
    Pet = 100,
    ActionId = Pet + int(std::size(animals)),
    Tile = ActionId + int(std::size(clips))
};
struct Hit {
    RectF rect;
    int id;
};
struct Gaze {
    double x = 0, y = 0, hx = 0, hy = 0, vx = 0, vy = 0;
    void follow(double dx, double dy, double dt) {
        double len = sqrt(dx * dx + dy * dy + 82 * 82), weight = 1 - exp(-38 * dt);
        x += (dx / len - x) * weight;
        y += (dy / len - y) * weight;
        auto step = [dt](double &p, double &v, double t) {
            double d = p - t, a = v + 18 * d, decay = exp(-18 * dt);
            p = t + (d + a * dt) * decay;
            v = (v - 18 * a * dt) * decay;
        };
        step(hx, vx, x);
        step(hy, vy, y);
    }
    bool moving() const {
        return std::abs(vx) + std::abs(vy) > .06 || std::abs(hx - x) + std::abs(hy - y) > .005;
    }
};

inline int mix(int a, int b, float t) {
    int value = 0;
    for (int shift : {0, 8, 16})
        value |= int(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t + .5f) << shift;
    return value;
}
inline void rounded(GraphicsPath &p, RectF r, float radius) {
    float d = std::min({radius * 2, r.Width, r.Height});
    p.AddArc(r.X, r.Y, d, d, 180.f, 90.f);
    p.AddArc(r.GetRight() - d, r.Y, d, d, 270.f, 90.f);
    p.AddArc(r.GetRight() - d, r.GetBottom() - d, d, d, 0.f, 90.f);
    p.AddArc(r.X, r.GetBottom() - d, d, d, 90.f, 90.f);
    p.CloseFigure();
}
inline void image(Graphics &g, Bitmap &b, RectF target, float alpha = 1) {
    if (alpha <= 0)
        return;
    if (alpha >= 1) {
        g.DrawImage(&b, target);
        return;
    }
    ImageAttributes attr;
    ColorMatrix cm = {
        {{1, 0, 0, 0, 0}, {0, 1, 0, 0, 0}, {0, 0, 1, 0, 0}, {0, 0, 0, alpha, 0}, {0, 0, 0, 0, 1}}};
    attr.SetColorMatrix(&cm);
    g.DrawImage(&b, target, 0.f, 0.f, float(b.GetWidth()), float(b.GetHeight()), UnitPixel, &attr);
}

struct Controls {
    Graphics *g = nullptr;
    Config cfg;
    float scale = 1, ox = 0, oy = 0, offsetX = 0, offsetY = 0, clipTop = 0;
    double dt = 0;
    bool animating = false, reduced = false, snapshot = false;
    int pressed = 0, hover = 0, focus = 0;
    std::vector<Hit> hits;
    std::map<int, Spring> springs;
    Microsoft::WRL::ComPtr<IStream> stream;
    std::unique_ptr<Bitmap> brand;
    std::map<std::tuple<bool, bool, float>, std::unique_ptr<Font>> fonts;
    const wchar_t *typefaces[2] = {};
    Font &getFont(float size, bool bold, bool chinese) {
        auto &font = fonts[{chinese, bold, size}];
        if (!font) {
            auto &typeface = typefaces[chinese];
            if (!typeface) {
                for (auto name : {chinese ? L"Microsoft YaHei UI" : L"Segoe UI",
                                  chinese ? L"PingFang SC" : L"Arial", L"Arial Unicode MS", L"Tahoma"}) {
                    FontFamily candidate(name);
                    if (candidate.GetLastStatus() == Ok) {
                        typeface = name;
                        break;
                    }
                }
            }
            if (typeface)
                font.reset(new Font(typeface, size, bold ? FontStyleBold : FontStyleRegular, UnitPixel));
            if (!font || font->GetLastStatus() != Ok)
                font.reset(new Font(FontFamily::GenericSansSerif(), size, FontStyleRegular, UnitPixel));
        }
        return *font;
    }
    Motion vm;
    Painter painter;
    Preview preview;
    std::map<std::pair<Thumb, wstring>, Surface> thumbs;
    int budget = 0;
    bool pending = false;

    void init(bool asynchronous = false) {
        if (asynchronous)
            preview.start();
        else
            vm.init();
        Resource r(104);
        stream.Attach(SHCreateMemStream(r.p, r.size));
        check(stream != nullptr);
        brand.reset(Bitmap::FromStream(stream.Get()));
        check(brand && brand->GetLastStatus() == Ok);
    }
    const wchar_t *tr(const wchar_t *zh, const wchar_t *en) const { return cfg.tr(zh, en); }
    SliderDrag sliderDrag;
    float spring(int id, float goal, Curve curve = snap) {
        auto [it, fresh] = springs.try_emplace(id);
        auto &s = it->second;
        s.step(goal, (fresh || reduced || snapshot) ? -1 : dt, curve);
        if (s.x != goal || s.v)
            animating = true;
        return float(s.x);
    }
    void box(RectF r, float radius, int color, int alpha = 255, float edge = 0, int edgeColor = 0xd8d8d8) {
        GraphicsPath p;
        rounded(p, r, radius);
        if (alpha) {
            SolidBrush b(ink(color, alpha));
            g->FillPath(&b, &p);
        }
        if (edge > 0) {
            Pen pen(ink(edgeColor), edge);
            g->DrawPath(&pen, &p);
        }
    }
    void oval(float x, float y, float w, float h, int color, int alpha = 255) {
        SolidBrush b(ink(color, alpha));
        g->FillEllipse(&b, x - w / 2, y - h / 2, w, h);
    }
    void line(float x, float y, float u, float v, float width = 1, int color = black) {
        Pen pen(ink(color), width);
        pen.SetLineCap(LineCapRound, LineCapRound, DashCapRound);
        g->DrawLine(&pen, x, y, u, v);
    }
    void label(const wstring &s, float x, float y, float width, float size = 14, bool bold = false,
               int color = black, bool center = false, float height = 0) {
        SolidBrush b(ink(color));
        bool chinese = cfg.zh || s == L"中文";
        Font &font = getFont(size, bold, chinese);
        StringFormat format(StringFormat::GenericTypographic());
        format.SetLineAlignment(StringAlignmentCenter);
        if (center)
            format.SetAlignment(StringAlignmentCenter);
        if (!height)
            format.SetFormatFlags(StringFormatFlagsNoWrap | StringFormatFlagsNoClip);
        float h = height ? height : size * 2;
        // Shrink only when the OS font has wider metrics than the reference.
        auto state = g->Save();
        if (!height) {
            RectF bounds;
            g->MeasureString(s.c_str(), -1, &font, PointF(0.f, 0.f), &format, &bounds);
            if (bounds.Width > width) {
                g->TranslateTransform(x, y);
                g->ScaleTransform(width / bounds.Width, 1);
                x = y = 0;
                width = bounds.Width;
            }
        }
        g->DrawString(s.c_str(), -1, &font, RectF(x, y - h / 2, width, h), &format, &b);
        if (bold && chinese && typefaces[1] && wcscmp(typefaces[1], L"Microsoft YaHei UI") != 0) {
            // Some fallback CJK fonts have no separate bold face.
            g->DrawString(s.c_str(), -1, &font, RectF(x + size * .035f, y - h / 2, width, h), &format, &b);
        }
        g->Restore(state);
    }
    void hit(int id, RectF r) {
        if (focus == id)
            box(r, 12, 0, 0, 2, gold);
        r.X += offsetX;
        r.Y += offsetY;
        if (clipTop) {
            float bottom = std::min(617.f, r.GetBottom());
            r.Y = std::max(clipTop, r.Y);
            r.Height = bottom - r.Y;
            if (r.Height <= 0)
                return;
        }
        hits.push_back({r, id});
    }
    int find(PointF pt) const {
        for (auto i = hits.rbegin(); i != hits.rend(); ++i)
            if (i->rect.Contains(pt))
                return i->id;
        return 0;
    }
    void pill(int id, RectF r, const wstring &text, float font = 14, int color = paper) {
        hit(id, r);
        float d = spring(1000 + id, !reduced && pressed == id ? 1.f : 0.f, press);
        // Transform the button, keeping font cache keys independent of time.
        auto state = g->Save();
        float x = r.X + r.Width / 2, y = r.Y + r.Height / 2;
        g->TranslateTransform(x, y);
        g->ScaleTransform(1 - .05f * d, 1 - .05f * d);
        g->TranslateTransform(-x, -y);
        box(r, r.Height / 2, hover == id ? mix(color, 0xffffff, .65f) : color);
        label(text, r.X + 6, y, r.Width - 12, font, true, black, true);
        g->Restore(state);
    }
    // Cached cards contain the labels. Knobs, tracks and slider percentages
    // are composited separately, so dragging a control never rerenders a page.
    struct Overlay {
        int id;
        float x, y, clip;
        bool on, big;
    };
    struct Segment {
        int first, index;
        RectF rect;
        float clip;
        std::vector<const wchar_t *> names;
    };
    struct Overlays {
        std::vector<Overlay> controls;
        std::vector<Segment> segments;
    };
    Overlays *collecting = nullptr;
    void toggle(int id, float x, float y, bool on, bool big = false, float alpha = 1) {
        if (collecting) {
            collecting->controls.push_back({id, x, y + offsetY, clipTop, on, big});
            return;
        }
        float t = spring(id, on ? 1.f : 0.f), h = big ? 37.f : 27.f, w = big ? 63.f : 45.f;
        int opacity = int(255 * std::clamp(alpha, 0.f, 1.f));
        box({x - w, y - h / 2, w, h}, h / 2, mix(0xa6a6a6, gold, std::clamp(t, 0.f, 1.f)), opacity);
        float cx = x - w + h / 2 + t * (w - h), d = big ? 31.f : 21.f;
        oval(cx, y + 1, d + 1, d + 1, black, opacity / 10);
        oval(cx, y, d, d, 0xffffff, opacity);
        oval(cx, y, d - 10 + (big ? 0 : 2), d - 10 + (big ? 0 : 2), 0x050505, opacity);
        if (pressed == id)
            box({x - w, y - h / 2, w, h}, h / 2, gray, 56);
    }
    void row(int id, float y, float h, const wchar_t *title, const wchar_t *hint, bool on) {
        hit(id, {633, y, 275, h});
        if (hover == id)
            box({633, y, 275, h}, 17, 0xffffff, 72);
        label(title, 649, y + 24, 189, 14.5f);
        label(hint, 649, y + 24 + (h - 29) / 2, 193, 12.4f, false, muted, false, h - 29);
        toggle(id, 892, y + h / 2, on);
    }
    void divider(float y) { line(649, y, 892, y, 1, 0xd5d5d5); }
    static bool isSlider(int id) { return id == Volume || id == Opacity || id == PetSize; }
    static SliderRange sliderRange(int id) {
        return id == Volume ? volumeTrack : id == PetSize ? sizeTrack : opacityTrack;
    }
    int &sliderValue(int id) { return id == Volume ? cfg.volume : id == PetSize ? cfg.size : cfg.opacity; }
    void slider(int id, float y, const wchar_t *title) {
        label(title, 649, y, 145, 14.5f);
        hit(id, {638, y + 12, 265, 34});
        if (collecting) {
            collecting->controls.push_back({id, 649, y + offsetY, clipTop, false, false});
            return;
        }
        track(id, y);
    }
    void track(int id, float y) {
        auto range = sliderRange(id);
        int value = sliderValue(id);
        float x = range.center(value);
        wstring text = std::to_wstring(value) + L"%";
        if (id == PetSize) {
            if (value == 55)
                text = tr(L"小", L"Small");
            if (value == 95)
                text = tr(L"中", L"Medium");
            if (value == 116)
                text = tr(L"大", L"Large");
            label(text, 841, y, 67, 14.5f, false, muted, true);
            y += 10;
            box({range.left, y + 26, range.width, 6}, 3, 0xd2d2d2);
        } else {
            label(text, 852, y, 45, 14.5f, false, muted);
            box({range.left, y + 26, range.width, 6}, 3, 0xd2d2d2);
            if (x > range.left)
                box({range.left, y + 26, x - range.left, 6}, 3, gold);
        }
        float lift = spring(id, !reduced && pressed == id ? 1.f : 0.f, press);
        float side = 24 * (1 + .18f * lift);
        oval(x, y + 30 + 2 * lift, side + 2, side + 2, black, int(20 + 30 * lift));
        oval(x, y + 29, side, side, paper);
        oval(x, y + 29, side * 2 / 3, side * 2 / 3, 0x050505);
    }
    void segment(int first, int index, RectF r, const std::vector<const wchar_t *> &names) {
        if (collecting) {
            RectF placed = r;
            placed.Y += offsetY;
            collecting->segments.push_back({first, index, placed, clipTop, names});
        } else
            box(r, r.Height / 2, first == Lang ? 0xe1e1e1 : gray);
        float w = (r.Width - 6) / names.size(), x = r.X + 3, chosen = x + index * w, sw = w;
        auto width = [&](int i) {
            constexpr float widths[] = {46, 46, 59, 75, 43};
            static_assert(std::size(widths) == std::size(families));
            return first == Group && !cfg.zh ? widths[i] : w;
        };
        chosen = x;
        for (int j = 0; j < index; j++)
            chosen += width(j);
        sw = width(index);
        if (!collecting) {
            float left = spring(2000 + first, chosen, slide);
            box({left, r.Y + 3, spring(3000 + first, sw, slide), r.Height - 6}, 19, paper, 255, 1);
        }
        int i = 0;
        for (auto s : names) {
            float item = width(i);
            if (collecting)
                hit(first + i, {x, r.Y, item, r.Height});
            else {
                if (focus == first + i)
                    box({x, r.Y, item, r.Height}, 12, 0, 0, 2, gold);
                label(s, x + 3, r.Y + r.Height / 2, item - 6, first == Group ? 12.4f : 13.5f,
                      i == index, black, true);
            }
            x += item;
            ++i;
        }
    }
    void picture(int pet, int clip, float x, float y, float factor = .55f, bool avatar = false) {
        if (clipTop && (y + offsetY + 65 < clipTop || y + offsetY - 65 > 619))
            return;
        double phase = .5;
        float f = .85f, dy = 15;
        switch (clip) {
        case 1:
            phase = .125;
            f = 1.06f;
            dy = 22;
            break;
        case 8:
            phase = .23;
            f = 1;
            dy = 19;
            break;
        case 15:
            phase = .85;
            f = 1;
            dy = 20;
            break;
        case 11:
            phase = .68;
            f = .82f;
            dy = 12;
            break;
        case 6:
            phase = .09;
            f = 1;
            dy = 22;
            break;
        case 14:
            phase = .43;
            f = .64f;
            dy = 15;
            break;
        case 3:
            phase = .75;
            f = 1;
            dy = 20;
            break;
        }
        if (avatar) {
            x += 4;
            dy = float(animals[pet].avatarY);
        }
        int ratio = std::clamp(int(ceil(scale)), 2, 4);
        Thumb slot(pet, clip, int(factor * 100 + .5f), ratio, cfg.shading);
        Shot shot{pet, clip, ratio, cfg.shading, cfg.style(pet), phase};
        shot.thumbnail = factor * f;
        if (preview.active()) {
            auto cached = preview.thumb(slot, shot, pending);
            if (!cached)
                return;
            image(*g, *cached->bitmap, {x - 64, y + dy - 102, 128, 140});
            return;
        }
        if (thumbs.size() > 96)
            thumbs.clear();
        auto key = std::make_pair(slot, shot.color);
        auto it = thumbs.find(key);
        if (it == thumbs.end()) {
            if (!snapshot && budget-- <= 0) {
                pending = true;
                return;
            }
            shot.draw(vm, painter, thumbs[key]);
            it = thumbs.find(key);
        }
        image(*g, *it->second.bitmap, {x - 64, y + dy - 102, 128, 140});
    }
};
} // namespace ui
