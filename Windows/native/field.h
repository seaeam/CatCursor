#pragma once
#include <algorithm>
#include <cmath>

namespace petfx {
// The rig owns all arrays. A batch covers one pose, including its optional
// body snapshot for markings and the extra joins under a crouching animal.
struct Field {
    // width, height, origin x/y, cell size, direction stride, crouch, ear melt,
    // two ear tips (x/y), snapshot index (-1 for none), operation count,
    // four inclusive leg bounds (left, top, right, bottom) and shape count.
    const double *params;
    const double *ops; // part, first shape, last shape, smoothing, inset
    double *support;
    const double *cosine, *sine, *cx, *cy, *xx, *xy, *yy;
    float *parts[10], *sum, *raw, *tmp;

    static constexpr int directions = 48, shapes = 220;
    bool build() const {
#if defined(__clang__)
        // Preserve JavaScript's separate double rounding on ARM64.
#pragma clang fp contract(off)
#endif
        const int width = int(params[0]), height = int(params[1]);
        const int step = int(params[5]), count = int(params[13]);
        if (width <= 0 || height <= 0 || !(params[4] > 0) || (step != 1 && step != 2))
            return false;
        const Grid grid{width, height, params[2], params[3], params[4]};
        const int size = width * height;
        // Project onto the rig's own direction samples. Shadow rendering
        // uses additional point arrays, but the distance field only needs
        // the support value for each direction.
        const int active = int(params[30]);
        for (int j = 0; j < active; ++j) {
            for (int k = 0; k < directions; k += step) {
                const double u = cosine[k], v = sine[k];
                const double x = xx[j] * u + xy[j] * v, y = xy[j] * u + yy[j] * v;
                support[j * directions + k] = cx[j] * u + cy[j] * v + std::sqrt(x * u + y * v);
            }
        }
        bool present[9]{};
        for (int part = 0; part < 9; ++part)
            std::fill_n(parts[part], size, 30.f);
        for (int index = 0; index <= count; ++index) {
            if (index == params[12])
                std::copy_n(parts[0], size, parts[9]);
            if (index == count)
                break;
            const double *op = ops + index * 5;
            if (!(op[0] >= 0 && op[0] < 9 && op[1] >= 0 && op[1] < active && op[2] >= 0 && op[2] < active))
                return false;
            const int part = int(op[0]);
            present[part] = true;
            stamp(grid, parts[part], int(op[1]), int(op[2]), step, op[3], op[4]);
        }
        auto passes = [&](double radius) {
            return int(std::round(2 * radius * radius / (grid.cell * grid.cell)));
        };
        for (int part = 1; part <= 4; ++part) {
            if (!present[part])
                continue;
            const double *rect = params + 14 + (part - 1) * 4;
            if (!(rect[0] >= 0 && rect[0] <= rect[2] && rect[2] < width && rect[1] >= 0 &&
                  rect[1] <= rect[3] && rect[3] < height))
                return false;
            blur(parts[part], width, passes(1.1), int(rect[0]), int(rect[1]), int(rect[2]), int(rect[3]));
        }
        // Keep the unblurred blend around the ear tips. The tail joins last,
        // after the torso softening, so narrow tails keep their full outline.
        const double join = .5 + 4.5 * (1 - params[6]);
        for (int i = 0; i < size; ++i) {
            const double body = parts[0][i], skull = parts[6][i];
            double distance = melt(body, skull, 4);
            for (int part = 1; part <= 4; ++part)
                distance = std::min(distance, melt(body, parts[part][i], join));
            const double ear = std::min(parts[7][i], parts[8][i]);
            sum[i] = raw[i] = float(std::min(distance, melt(skull, ear, params[7])));
        }
        blur(sum, width, passes(1.7), 0, 0, width - 1, height - 1);
        for (int row = 0, i = 0; row < height; ++row) {
            const double y = grid.y + row * grid.cell;
            const double left = square(y - params[9]), right = square(y - params[11]);
            for (int col = 0; col < width; ++col, ++i) {
                const double x = grid.x + col * grid.cell;
                const double d2 = std::min(square(x - params[8]) + left, square(x - params[10]) + right);
                if (d2 < 144) {
                    const double t = std::max(0., (std::sqrt(d2) - 4) / 8);
                    const double weight = t * t * (3 - 2 * t);
                    sum[i] = float(raw[i] + (double(sum[i]) - raw[i]) * weight);
                }
                sum[i] = float(melt(sum[i], parts[5][i], 5));
            }
        }
        blur(sum, width, 1, 0, 0, width - 1, height - 1);
        return true;
    }

  private:
    struct Grid {
        int width, height;
        double x, y, cell;
    };
    static double square(double x) { return x * x; }
    static double melt(double a, double b, double radius) {
        const double overlap = radius - std::abs(a - b);
        return std::min(a, b) - (overlap > 0 ? square(overlap) / radius / 4 : 0);
    }
    // Match the rig's two Float32Array writes per separable blur pass.
    void blur(float *field, int stride, int passes, int left, int top, int right, int bottom) const {
        while (passes-- > 0) {
            for (int row = top; row <= bottom; ++row) {
                const int first = row * stride + left, last = row * stride + right;
                tmp[first] = field[first];
                tmp[last] = field[last];
                for (int i = first + 1; i < last; ++i)
                    tmp[i] = float((field[i - 1] + 2. * field[i] + field[i + 1]) * .25);
            }
            for (int row = top + 1; row < bottom; ++row) {
                const int last = row * stride + right;
                for (int i = row * stride + left; i <= last; ++i)
                    field[i] = float((tmp[i - stride] + 2. * tmp[i] + tmp[i + stride]) * .25);
            }
        }
    }
    // Signed distance to the convex hull between two projected ellipsoids.
    void stamp(const Grid &grid, float *field, int first, int last, int step, double smooth,
               double inset) const {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        constexpr double margin = 7, diagonal = .70710678118654752440;
        constexpr int octant = directions / 8;
        double extent[directions];
        const double *a = support + directions * first, *b = support + directions * last;
        for (int i = 0; i < directions; i += step)
            extent[i] = std::max(a[i], b[i]) - inset;
        const int left = std::max(0, int(std::floor((-extent[24] - margin - grid.x) / grid.cell)));
        const int right = std::min(grid.width - 1, int(std::ceil((extent[0] + margin - grid.x) / grid.cell)));
        const int top = std::max(0, int(std::floor((-extent[36] - margin - grid.y) / grid.cell)));
        const int bottom =
            std::min(grid.height - 1, int(std::ceil((extent[12] + margin - grid.y) / grid.cell)));
        const double midX = (cx[first] + cx[last]) / 2, midY = (cy[first] + cy[last]) / 2;
        auto radius = [&](int i) { return std::sqrt(std::max(xx[i], yy[i]) + std::abs(xy[i])); };
        const double length = std::hypot(cx[first] - cx[last], cy[first] - cy[last]);
        const double bound = std::max(radius(first), radius(last)) + length / 2 - inset;
        for (int row = top; row <= bottom; ++row) {
            const double y = grid.y + row * grid.cell, dy2 = square(y - midY);
            for (int col = left; col <= right; ++col) {
                float &out = field[row * grid.width + col];
                const double old = out;
                if (old < -margin)
                    continue;
                const double x = grid.x + col * grid.cell;
                const double cutoff = bound + std::min(old + smooth, margin);
                if (cutoff < 0 || square(x - midX) + dy2 > square(cutoff))
                    continue;

                // Locate the nearest supporting plane with eight coarse directions,
                // then walk to the local maximum and interpolate the neighboring pair.
                const double d1 = (x + y) * diagonal, d2 = (y - x) * diagonal;
                double best = x - extent[0];
                int angle = 0;
                auto test = [&](int sector, double projection) {
                    const double candidate = projection - extent[sector * octant];
                    if (candidate > best) {
                        best = candidate;
                        angle = sector * octant;
                    }
                };
                test(1, d1);
                test(2, y);
                test(3, d2);
                test(4, -x);
                test(5, -d1);
                test(6, -y);
                test(7, -d2);
                if (best > old + smooth || best > margin)
                    continue;
                auto distance = [&](int i) { return x * cosine[i] + y * sine[i] - extent[i]; };
                auto next = [&] { return angle + step == directions ? 0 : angle + step; };
                auto prev = [&] { return angle ? angle - step : directions - step; };
                double after = distance(next()), before = distance(prev());
                if (after > best) {
                    do {
                        before = best;
                        best = after;
                        angle = next();
                        after = distance(next());
                    } while (after > best);
                } else {
                    while (before > best) {
                        after = best;
                        best = before;
                        angle = prev();
                        before = distance(prev());
                    }
                }
                const double curvature = 2 * best - before - after;
                if (curvature > 1e-6)
                    best += square(after - before) / (8 * curvature);
                if (smooth) {
                    const double weight = std::max(smooth - std::abs(best - old), 0.) / smooth;
                    out = float(std::min(best, old) - square(weight) * smooth / 4);
                } else if (best < old) {
                    out = float(best);
                }
            }
        }
    }
};
} // namespace petfx
