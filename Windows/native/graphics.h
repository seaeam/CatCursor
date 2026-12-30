#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <memory>
#include <vector>
#include "motion.h"
#include <objidl.h>
namespace Gdiplus {
using std::max;
using std::min;
} // namespace Gdiplus
#include <gdiplus.h>

namespace draw {
using namespace Gdiplus;
}
#include "scan.h"
namespace draw {
constexpr float degrees = 57.2957795f;
inline Color ink(int rgb, int alpha = 255) {
    return Color((UINT(alpha) << 24) | (rgb & 0xffffff));
}

// A DIB shared between the path renderer, lighting pass and compositor.
// Persistent per window. No PNG decoding or frame allocation while moving.
struct Surface {
    HDC dc = CreateCompatibleDC(nullptr);
    HBITMAP dib = nullptr;
    HGDIOBJ old = nullptr;
    BYTE *pixels = nullptr;
    int w = 0, h = 0;
    std::unique_ptr<Bitmap> bitmap;
    std::unique_ptr<Graphics> canvas;
    struct LightColumn {
        int l, r;
        float fx;
    };
    std::vector<LightColumn> lightColumns;
    Surface() = default;
    Surface(const Surface &) = delete;
    void release() {
        canvas.reset();
        bitmap.reset();
        if (dib) {
            SelectObject(dc, old);
            DeleteObject(dib);
            dib = nullptr;
        }
    }
    ~Surface() {
        release();
        DeleteDC(dc);
    }
    void resize(int width, int height) {
        if (width == w && height == h)
            return;
        release();
        w = width;
        h = height;
        BITMAPINFO info{};
        info.bmiHeader = {sizeof(BITMAPINFOHEADER), w, -h, 1, 32, BI_RGB};
        dib = CreateDIBSection(nullptr, &info, DIB_RGB_COLORS, (void **)&pixels, nullptr, 0);
        check(dc && dib);
        old = SelectObject(dc, dib);
        bitmap.reset(new Bitmap(w, h, 4 * w, PixelFormat32bppPARGB, pixels));
        canvas.reset(Graphics::FromImage(bitmap.get()));
        check(canvas && canvas->GetLastStatus() == Ok);
        canvas->SetSmoothingMode(SmoothingModeAntiAlias);
        canvas->SetTextRenderingHint(TextRenderingHintAntiAliasGridFit);
        canvas->SetPixelOffsetMode(PixelOffsetModeHalf);
    }
    void flush() { canvas->Flush(FlushIntentionSync); }
    void save(const std::wstring &file) {
        flush();
        CLSID png = {0x557cf406, 0x1a04, 0x11d3, {0x9a, 0x73, 0x00, 0x00, 0xf8, 0x1e, 0xf3, 0x2e}};
        check(bitmap->Save(file.c_str(), &png, nullptr) == Ok);
    }
    // Same hard-light blend as Drawing.swift. Preserve alpha on the rim
    // and interpolate normal-map samples in the original joint coordinate space.
    void light(const Coverage &mask, const BYTE *rgb, int cols, int rows, PointF start, PointF end) {
        flush();
        Matrix mat;
        canvas->GetTransform(&mat);
        PointF bounds[] = {start, end};
        mat.TransformPoints(bounds, 2);
        float x0 = bounds[0].X, y0 = bounds[0].Y, x1 = bounds[1].X, y1 = bounds[1].Y;
        if (x1 <= x0 || y1 <= y0)
            return;
        // The coverage is already bounded by the surface. Calculate the
        // horizontal sampling coordinates once, using the original light map.
        const int left = std::max(mask.left, int(x0)), right = std::min(mask.right, int(ceil(x1)));
        const int top = std::max(mask.top, int(y0)), bottom = std::min(mask.bottom, int(ceil(y1)));
        if (left >= right || top >= bottom)
            return;
        float sx = cols / (x1 - x0), sy = rows / (y1 - y0);
        if (int(lightColumns.size()) < right - left)
            lightColumns.resize(right - left);
        for (int x = left; x < right; ++x) {
            float fx = std::clamp((x + .5f - x0) * sx - .5f, 0.f, float(cols - 1));
            int ix = int(fx);
            lightColumns[x - left] = {ix * 4, std::min(ix + 1, cols - 1) * 4, fx - ix};
        }
        for (int y = top; y < bottom; ++y) {
            float fy = std::clamp((y + .5f - y0) * sy - .5f, 0.f, float(rows - 1));
            int iy = int(fy);
            fy -= iy;
            const BYTE *a = rgb + 4 * cols * iy;
            const BYTE *b = iy + 1 < rows ? a + 4 * cols : a;
            const BYTE *row = mask.pixels.data() + (y - mask.top) * mask.stride() + (left - mask.left);
            BYTE *dest = pixels + 4 * (w * y + left);
            for (int i = 0; i < right - left; ++i, dest += 4) {
                const int coverage = row[i];
                if (!dest[3] || !coverage)
                    continue;
                const auto [l, r, fx] = lightColumns[i];
                for (int c = 0; c < 3; c++) {
                    float u = a[l + c] + fx * (a[r + c] - a[l + c]),
                          v = b[l + c] + fx * (b[r + c] - b[l + c]);
                    float k = (u + (v - u) * fy) * (2.f / 255);
                    auto &d = dest[2 - c];
                    float lit = k <= 1 ? d * k : dest[3] - (dest[3] - d) * (2 - k);
                    d = BYTE(.5f + d + (lit - d) * (coverage / 255.f));
                }
            }
        }
    }
};

struct Painter {
    Scan scan;
    std::array<Coverage, 16> masks;
    std::vector<PointF> curves;
    struct State {
        GraphicsState state;
        int depth;
    };
    std::vector<State> stack;
    void fill(Surface &dest, GraphicsPath &path, const Coverage *clip, int color, float opacity,
              const Gradient *grad = nullptr) {
        auto &mask = masks.back();
        scan.raster(path, *dest.canvas, mask, dest.w, dest.h, clip);
        if (mask.top >= mask.bottom)
            return;
        float matrix[6]{};
        if (grad) {
            // raster() captured this path's transform and refreshes it on
            // every draw, including after a gradient or shadow inverts it.
            if (scan.transform.Invert() != Ok)
                return;
            scan.transform.GetElements(matrix);
        }
        auto src = mask.pixels.data();
        for (int y = mask.top; y < mask.bottom; ++y) {
            auto dst = dest.pixels + 4 * (y * dest.w + mask.left);
            for (int x = mask.left; x < mask.right; x++, src++, dst += 4) {
                if (!*src)
                    continue;
                if (grad)
                    grad->pixel(dst, (x + .5f) * matrix[0] + (y + .5f) * matrix[2] + matrix[4],
                                (x + .5f) * matrix[1] + (y + .5f) * matrix[3] + matrix[5], *src);
                else
                    blend(dst, color, int(*src * opacity + .5f));
            }
        }
    }
    void paint(Surface &dest, const double *d, float x, float y, float scale) {
        auto &g = *dest.canvas;
        memset(dest.pixels, 0, dest.w * dest.h * 4);
        auto base = g.Save();
        g.TranslateTransform(x, y);
        g.ScaleTransform(scale, scale);
        GraphicsPath path(FillModeWinding);
        stack.clear();
        int depth = 0;
        bool filled = false;
        auto clip = [&]() -> Coverage * { return depth ? &masks[depth - 1] : nullptr; };
        PointF current{}, start{};
        const double *p = d + 5;
        const double *end = d + int(*d);
        auto num = [&]() { return float(*p++); };
        auto point = [&]() { return PointF{num(), num()}; };
        auto color = [&]() {
            int rgb = int(*p++);
            return ink(rgb, int(num() * 255 + .5f));
        };
        auto rule = [&]() { path.SetFillMode(num() ? FillModeAlternate : FillModeWinding); };
        while (p < end) {
            int opcode = int(*p++);
            // Only save() preserves the just-filled geometry, transform and
            // parent clip. Every other command invalidates the scratch mask.
            bool reuse = filled && opcode == 15 && path.GetFillMode() == (*p ? FillModeAlternate : FillModeWinding);
            if (opcode != 1)
                filled = false;
            switch (opcode) {
            case 1:
                stack.push_back({g.Save(), depth});
                break;
            case 2:
                check(!stack.empty());
                g.Restore(stack.back().state);
                depth = stack.back().depth;
                stack.pop_back();
                break;
            case 3: {
                auto v = point();
                g.TranslateTransform(v.X, v.Y);
                break;
            }
            case 4: {
                auto v = point();
                g.ScaleTransform(v.X, v.Y);
                break;
            }
            case 5:
                g.RotateTransform(num() * degrees);
                break;
            case 6: {
                Matrix m{num(), num(), num(), num(), num(), num()};
                g.MultiplyTransform(&m);
                break;
            }
            case 7:
                path.Reset();
                path.SetFillMode(FillModeWinding);
                break;
            case 8:
                path.StartFigure();
                start = current = point();
                break;
            case 9: {
                // Pattern contours often contain hundreds of consecutive
                // line segments. Submit one polyline per uninterrupted run.
                curves.clear();
                curves.push_back(current);
                for (;;) {
                    curves.push_back(point());
                    if (p >= end || *p != 9)
                        break;
                    ++p;
                }
                path.AddLines(curves.data(), int(curves.size()));
                current = curves.back();
                break;
            }
            case 10:
                path.CloseFigure();
                current = start;
                break;
            case 11:
            case 12: {
                // Contours can have 4,000+ quadratics. Batch the native call.
                curves.clear();
                curves.push_back(current);
                for (;;) {
                    auto a = point(), b = point();
                    if (opcode == 11) {
                        curves.emplace_back((current.X + 2 * a.X) / 3, (current.Y + 2 * a.Y) / 3);
                        curves.emplace_back((b.X + 2 * a.X) / 3, (b.Y + 2 * a.Y) / 3);
                        current = b;
                    } else {
                        curves.push_back(a);
                        curves.push_back(b);
                        current = point();
                    }
                    curves.push_back(current);
                    if (p >= end || *p != opcode)
                        break;
                    ++p;
                }
                path.AddBeziers(curves.data(), int(curves.size()));
                break;
            }
            case 13: {
                auto c = point();
                float r = num(), a = num() * degrees, b = num() * degrees, sweep = b - a;
                bool ccw = num() != 0;
                if (r <= 0)
                    break;
                if (std::abs(sweep) >= 359.999f)
                    path.AddEllipse(c.X - r, c.Y - r, 2 * r, 2 * r);
                else {
                    if (ccw && sweep > 0)
                        sweep -= 360;
                    if (!ccw && sweep < 0)
                        sweep += 360;
                    path.AddArc(c.X - r, c.Y - r, 2 * r, 2 * r, a, sweep);
                }
                path.GetLastPoint(&current);
                break;
            }
            case 14: {
                auto c = point(), r = point();
                float a = num() * degrees;
                GraphicsPath oval;
                oval.AddEllipse(-r.X, -r.Y, 2 * r.X, 2 * r.Y);
                Matrix m;
                m.Translate(c.X, c.Y);
                m.Rotate(a);
                oval.Transform(&m);
                path.AddPath(&oval, FALSE);
                break;
            }
            case 15: {
                rule();
                check(depth < 14);
                if (reuse)
                    std::swap(masks[depth], masks.back());
                else
                    scan.raster(path, g, masks[depth], dest.w, dest.h, clip());
                ++depth;
                break;
            }
            case 16: {
                rule();
                int rgb = int(*p++);
                float alpha = num();
                fill(dest, path, clip(), rgb, alpha);
                filled = true;
                break;
            }
            case 17: {
                float width = num();
                Pen pen(color(), width);
                pen.SetLineJoin(LineJoinRound);
                pen.SetLineCap(LineCapRound, LineCapRound, DashCapRound);
                g.DrawPath(&pen, &path);
                dest.flush();
                break;
            }
            case 18: {
                RectF r{num(), num(), num(), num()};
                path.AddRectangle(r);
                break;
            }
            case 19: {
                auto c = point();
                float r = num(), alpha = num();
                double stops[] = {0, 0, alpha, 1, 0, 0};
                Gradient shadow(c, 0, c, r, stops, 2);
                GraphicsPath disk;
                disk.AddEllipse(c.X - r, c.Y - r, r * 2, r * 2);
                fill(dest, disk, clip(), 0, 1, &shadow);
                break;
            }
            case 20: {
                auto a = point();
                float inner = num();
                auto b = point();
                float outer = num();
                int n = int(num());
                check(n >= 2 && n <= 32);
                Gradient grad(a, inner, b, outer, p, n);
                p += n * 3;
                fill(dest, path, clip(), 0, 1, &grad);
                break;
            }
            case 21: {
                auto a = point(), size = point();
                int cols = int(num()), rows = int(num());
                int slots = (cols * rows + 1) / 2;
                check(cols > 0 && rows > 0 && slots <= end - p);
                check(depth > 0);
                dest.light(*clip(), (const BYTE *)p, cols, rows, a, PointF(a.X + size.X, a.Y + size.Y));
                p += slots;
                break;
            }
            default:
                throw std::runtime_error("Unknown motion command");
            }
        }
        check(p == end && stack.empty());
        g.Restore(base);
        dest.flush();
    }
};
struct Layer : Surface {
    HWND hwnd = nullptr;
    bool visible = false;
    void hide() {
        if (visible)
            ShowWindow(hwnd, SW_HIDE);
        visible = false;
    }
    void show(double x, double y, int opacity = 255) {
        POINT pos{LONG(std::round(x)), LONG(std::round(y))}, src{};
        SIZE size{w, h};
        BLENDFUNCTION blend{AC_SRC_OVER, 0, BYTE(opacity), AC_SRC_ALPHA};
        check(UpdateLayeredWindow(hwnd, nullptr, &pos, &size, dc, &src, 0, &blend, ULW_ALPHA) != FALSE);
        if (!visible)
            ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        visible = true;
    }
};
} // namespace draw
