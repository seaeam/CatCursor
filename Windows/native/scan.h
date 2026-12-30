#pragma once
// Rasterize the rig's short curves into reusable coverage masks. In particular,
// avoid creating and intersecting thousands of GDI regions for every paw,
// ear and tail ring. Horizontal coverage is analytic, vertical coverage uses
// eight samples. Only the bounding box of the new part is visited.
namespace draw {
struct Coverage {
    int left = 0, top = 0, right = 0, bottom = 0;
    std::vector<BYTE> pixels;
    int stride() const { return right - left; }
};
struct Scan {
    static constexpr int rows = 8;
    struct Edge {
        float x;
        int sign;
    };
    std::vector<std::vector<Edge>> edges;
    std::vector<float> areas;
    std::vector<PointF> points;
    std::vector<BYTE> types;
    Matrix transform;
    int begin = 0, end = 0;
    void line(PointF a, PointF b) {
        int sign = 1;
        if (a.Y > b.Y) {
            std::swap(a, b);
            sign = -1;
        }
        int y0 = std::max(begin, int(ceilf(a.Y * rows - .5f)));
        int y1 = std::min(end, int(ceilf(b.Y * rows - .5f)));
        if (y0 >= y1)
            return;
        float dx = (b.X - a.X) / (b.Y - a.Y);
        float x = a.X + ((y0 + .5f) / rows - a.Y) * dx;
        for (int y = y0; y < y1; y++, x += dx / rows)
            edges[y - begin].push_back({x, sign});
    }
    static PointF mid(PointF a, PointF b) { return {(a.X + b.X) * .5f, (a.Y + b.Y) * .5f}; }
    void curve(PointF a, PointF b, PointF c, PointF d, int depth = 0) {
        float u = fabsf(a.X - 2 * b.X + c.X) + fabsf(a.Y - 2 * b.Y + c.Y);
        float v = fabsf(b.X - 2 * c.X + d.X) + fabsf(b.Y - 2 * c.Y + d.Y);
        if ((u < .17f && v < .17f) || depth == 9) {
            line(a, d);
            return;
        }
        auto ab = mid(a, b), bc = mid(b, c), cd = mid(c, d), l = mid(ab, bc), r = mid(bc, cd), m = mid(l, r);
        curve(a, ab, l, m, depth + 1);
        curve(m, r, cd, d, depth + 1);
    }
    void span(float start, float stop, int width) {
        float a = std::max(0.f, start), b = std::min(float(width), stop);
        if (b <= a)
            return;
        int i = int(a), j = int(b);
        if (i == j) {
            areas[i] += b - a;
            return;
        }
        areas[i] += 1 + i - a;
        ++i;
        for (; i < j; i++)
            areas[i] += 1;
        if (j < width)
            areas[j] += b - j;
    }
    void raster(GraphicsPath &path, Graphics &g, Coverage &mask, int w, int h, const Coverage *clip) {
        mask.left = mask.right = mask.top = mask.bottom = 0;
        if (clip && clip->top >= clip->bottom)
            return;
        int count = path.GetPointCount();
        if (!count)
            return;
        // The next path overwrites the active prefix. Keep the large contour
        // buffers when a small marking or eye is drawn in between.
        if (int(points.size()) < count) {
            points.resize(count);
            types.resize(count);
        }
        path.GetPathPoints(points.data(), count);
        path.GetPathTypes(types.data(), count);
        g.GetTransform(&transform);
        transform.TransformPoints(points.data(), count);
        float l = float(w), r = 0, t = float(h), b = 0;
        for (int i = 0; i < count; ++i) {
            const auto &p = points[i];
            l = std::min(l, p.X);
            t = std::min(t, p.Y);
            r = std::max(r, p.X);
            b = std::max(b, p.Y);
        }
        mask.left = std::max(clip ? clip->left : 0, int(floorf(l)));
        mask.right = std::min(clip ? clip->right : w, int(ceilf(r)));
        mask.top = std::max(clip ? clip->top : 0, int(floorf(t)));
        mask.bottom = std::min(clip ? clip->bottom : h, int(ceilf(b)));
        int width = mask.stride(), height = mask.bottom - mask.top;
        if (width <= 0 || height <= 0) {
            mask.bottom = mask.top;
            return;
        }
        if (int(mask.pixels.size()) < width * height)
            mask.pixels.resize(width * height);
        areas.resize(width);
        begin = mask.top * rows;
        end = mask.bottom * rows;
        if (int(edges.size()) < height * rows)
            edges.resize(height * rows);
        for (int i = 0; i < height * rows; i++)
            edges[i].clear();
        PointF first = points[0], last = first;
        for (int k = 1; k < count; ++k) {
            int type = types[k] & 7;
            if (type == 0) {
                line(last, first);
                first = points[k];
            } else if (type == 3 && k + 2 < count) {
                curve(last, points[k], points[k + 1], points[k + 2]);
                k += 2;
            } else
                line(last, points[k]);
            last = points[k];
        }
        line(last, first);
        bool odd = path.GetFillMode() == FillModeAlternate;
        for (int y = 0; y < height; y++) {
            std::fill(areas.begin(), areas.end(), 0);
            for (int j = 0; j < rows; j++) {
                auto &crossings = edges[y * rows + j];
                if (crossings.empty())
                    continue;
                // A single interval is the common case for a limb, patch or
                // shadow. Keep the winding rule even for coincident edges.
                if (crossings.size() == 2) {
                    const auto &a = crossings[0], &b = crossings[1];
                    if (odd || a.sign != b.sign)
                        span(std::min(a.x, b.x) - mask.left, std::max(a.x, b.x) - mask.left, width);
                    continue;
                }
                std::sort(crossings.begin(), crossings.end(), [](Edge a, Edge b) { return a.x < b.x; });
                int winding = 0;
                float start = 0;
                for (auto hit : crossings) {
                    if (!winding)
                        start = hit.x;
                    winding = odd ? 1 - winding : winding + hit.sign;
                    if (!winding)
                        span(start - mask.left, hit.x - mask.left, width);
                }
            }
            auto dst = mask.pixels.data() + y * width;
            auto src = clip ? clip->pixels.data() + (y + mask.top - clip->top) * clip->stride() + mask.left -
                                  clip->left
                            : nullptr;
            for (int x = 0; x < width; x++)
                dst[x] = BYTE(.5f + std::min(1.f, areas[x] / rows) * (src ? src[x] : 255));
        }
    }
};
inline void blend(BYTE *out, int rgb, int a) {
    if (!a)
        return;
    if (a == 255) {
        out[0] = BYTE(rgb);
        out[1] = BYTE(rgb >> 8);
        out[2] = BYTE(rgb >> 16);
        out[3] = 255;
        return;
    }
    for (int i = 0; i < 3; i++)
        out[i] = BYTE((out[i] * (255 - a) + ((rgb >> (i * 8)) & 255) * a + 127) / 255);
    out[3] = BYTE(a + (out[3] * (255 - a) + 127) / 255);
}
struct Gradient {
    struct Stop {
        float position, r, g, b, alpha;
    };
    Stop stops[32];
    int count;
    float x, y, dx, dy, dr, radius, A;
    bool radial;
    Gradient(PointF a, float inner, PointF b, float outer, const double *data, int n) {
        count = n;
        radial = outer > 0;
        x = a.X;
        y = a.Y;
        dx = b.X - x;
        dy = b.Y - y;
        radius = inner;
        dr = outer - inner;
        A = dx * dx + dy * dy - dr * dr;
        for (int i = 0; i < n; i++) {
            int c = int(data[3 * i + 1]);
            stops[i] = {float(data[3 * i]), float(c >> 16 & 255), float(c >> 8 & 255), float(c & 255),
                        float(data[3 * i + 2])};
        }
    }
    void pixel(BYTE *dst, float px, float py, int cover) const {
        float u = px - x, v = py - y, B = u * dx + v * dy + radius * dr;
        float t = 0;
        if (radial) {
            float C = u * u + v * v - radius * radius;
            if (std::abs(A) > .00001f)
                t = (B - sqrtf(std::max(0.f, B * B - A * C))) / A;
        } else if (A > 0)
            t = B / A;
        int i = 0;
        while (i < count - 2 && t > stops[i + 1].position)
            i++;
        const auto &a = stops[i];
        const auto &b = stops[i + 1];
        float f = std::clamp((t - a.position) / std::max(.00001f, b.position - a.position), 0.f, 1.f);
        int alpha = int(cover * (a.alpha + f * (b.alpha - a.alpha)) + .5f);
        if (!alpha)
            return;
        int rgb = int(a.r + f * (b.r - a.r) + .5f) << 16 | int(a.g + f * (b.g - a.g) + .5f) << 8 |
                  int(a.b + f * (b.b - a.b) + .5f);
        blend(dst, rgb, alpha);
    }
};
} // namespace draw
