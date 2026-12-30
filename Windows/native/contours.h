#pragma once
#include <algorithm>
#include <cmath>
#include <vector>

namespace petfx {
// March the same oriented edges as the shared rig. Every vertex belongs
// to either a horizontal or a vertical cell edge. Preserve traversal order
// so non-zero winding, holes and the resulting command stream stay intact.
inline int trace(const double *info, const float *values, double *out, int capacity) {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    const int width = int(info[0]), height = int(info[1]);
    const double left = info[2], top = info[3], step = info[4], level = info[5];
    const int passes = int(info[6]), x0 = int(info[7]), y0 = int(info[8]), x1 = int(info[9]),
              y1 = int(info[10]);
    int cursor = int(info[11]);
    if (x0 >= x1 || y0 >= y1)
        return cursor;
    if (x0 < 0 || x1 >= width || y0 < 0 || y1 >= height || cursor < 0 || passes < 0 || passes > 32)
        return -2;
    static thread_local std::vector<int> next;
    const int start = 2 * y0 * width, end = 2 * (y1 + 1) * width;
    if (int(next.size()) < end)
        next.resize(end);
    std::fill(next.begin() + start, next.begin() + end, -1);
    for (int y = y0; y < y1; ++y) {
        for (int i = y * width + x0, last = y * width + x1; i < last; ++i) {
            const int code = (values[i] < level) | ((values[i + 1] < level) << 1) |
                             ((values[i + width + 1] < level) << 2) | ((values[i + width] < level) << 3);
            if (code == 0 || code == 15)
                continue;
            const int n = 2 * i, e = n + 3, s = n + 2 * width, w = n + 1;
            switch (code) {
            case 1:
                next[w] = n;
                break;
            case 2:
                next[n] = e;
                break;
            case 3:
                next[w] = e;
                break;
            case 4:
                next[e] = s;
                break;
            case 5:
                next[w] = n;
                next[e] = s;
                break;
            case 6:
                next[n] = s;
                break;
            case 7:
                next[w] = s;
                break;
            case 8:
                next[s] = w;
                break;
            case 9:
                next[s] = n;
                break;
            case 10:
                next[n] = e;
                next[s] = w;
                break;
            case 11:
                next[s] = e;
                break;
            case 12:
                next[e] = w;
                break;
            case 13:
                next[e] = n;
                break;
            case 14:
                next[n] = w;
                break;
            }
        }
    }
    for (int a = start; a < end; ++a) {
        if (next[a] < 0)
            continue;
        const int header = cursor++;
        for (int edge = a; next[edge] >= 0;) {
            if (cursor + 2 > capacity)
                return -1;
            const int index = edge / 2, y = index / width, x = index % width;
            const bool vertical = (edge & 1) != 0;
            const double v = values[index], other = values[index + (vertical ? width : 1)];
            const double t = std::clamp((level - v) / (other - v), 0., 1.);
            out[cursor++] = left + (x + (vertical ? 0 : t)) * step;
            out[cursor++] = top + (y + (vertical ? t : 0)) * step;
            const int following = next[edge];
            next[edge] = -1;
            edge = following;
        }
        const int count = cursor - header - 1;
        if (count < 12) {
            cursor = header;
            continue;
        }
        out[header] = count;
        // The three-point filter only needs one previous and one saved
        // first sample per coordinate. Avoid allocating one array per pass.
        double *p = out + header + 1;
        for (int pass = 0; pass < passes; ++pass) {
            double x = p[count - 2], y = p[count - 1], firstX = p[0], firstY = p[1];
            for (int i = 0; i < count; i += 2) {
                const double cx = p[i], cy = p[i + 1];
                p[i] = (x + 2 * cx + (i + 2 < count ? p[i + 2] : firstX)) * .25;
                p[i + 1] = (y + 2 * cy + (i + 2 < count ? p[i + 3] : firstY)) * .25;
                x = cx;
                y = cy;
            }
        }
    }
    return cursor;
}

struct Shapes {
    const unsigned char *part;
    const double *cx, *cy, *depth, *radius2, *invXX, *invXY, *invYY, *slopeX, *slopeY, *variance;
    int count;

    // A single pass for all visible masks. Only overlaps require a depth
    // comparison; use the exact projected ellipsoids, including the far ear.
    void visibility(const double *grid, const float *const *fields, signed char *owners) const {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        const int width = int(grid[0]), size = width * int(grid[1]);
        std::fill_n(owners, size, -1);
        for (int id = 0; id < 9; ++id) {
            const float *surface = fields[id];
            for (int k = 0; k < size; ++k)
                if (surface[k] <= .25f)
                    owners[k] = owners[k] == -1 ? static_cast<signed char>(id) : -2;
        }
        for (int k = 0; k < size; ++k) {
            if (owners[k] != -2)
                continue;
            const double u = grid[2] + (k % width) * grid[4], v = grid[3] + (k / width) * grid[4];
            double nearest = -1e9;
            owners[k] = -1;
            for (int j = 0; j < count; ++j) {
                const double dx = u - cx[j], dy = v - cy[j];
                if (dx * dx + dy * dy > radius2[j])
                    continue;
                const double z = 1 - (dx * dx * invXX[j] + 2 * dx * dy * invXY[j] + dy * dy * invYY[j]);
                if (z <= 0)
                    continue;
                const double d = depth[j] + slopeX[j] * dx + slopeY[j] * dy + std::sqrt(z * variance[j]);
                if (d > nearest) {
                    owners[k] = static_cast<signed char>(part[j]);
                    nearest = d;
                }
            }
        }
    }
};
inline void mask(int size, const signed char *owners, float *out, int part, int legs,
                 const float *const *surfaces) {
    for (int i = 0; i < size; ++i) {
        float d = surfaces[0][i];
        for (int leg = 1; leg <= legs; ++leg)
            d = std::min(d, surfaces[leg][i]);
        const int id = owners[i];
        out[i] = id >= 0 && id != part && !(id > 0 && id <= legs) ? std::max(1.f, d) : d;
    }
}
} // namespace petfx
