#pragma once
#include <algorithm>
#include <cmath>
#include <vector>

namespace petfx {
// Same ellipsoid lighting pass as the shared rig. Keep intermediate arithmetic
// in double and round at the same boundaries as the rig's Float32Array stores.
// params: key XYZ, rim XYZ, from, to, dark, bright, rim, shade RGB, glow RGB, back RGB.
inline void light(int count, const double *cx, const double *cy, const double *depth, const double *xx,
                  const double *yy, const double *invXX, const double *invXY, const double *invYY,
                  const double *slopeX, const double *slopeY, const double *variance, double originX,
                  double originY, double spacing, int cols, int rows, const double *params,
                  unsigned char *rgba, int stridePixels, unsigned char alpha = 255) {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    const bool rim = params[10] > 0;
    const int size = cols * rows;
    static thread_local std::vector<float> work;
    const auto needed = std::size_t(size) * (rim ? 5 : 4) + std::max(cols, rows);
    if (work.size() < needed)
        work.resize(needed);
    float *key = work.data(), *z = key + size, *weight = z + size, *shadow = weight + size;
    float *back = shadow + size, *line = rim ? back + size : back;
    std::fill_n(key, size, 0.f);
    std::fill_n(z, size, -1000.f);
    std::fill_n(weight, size, 0.f);
    if (rim)
        std::fill_n(back, size, 0.f);

    for (int n = 0; n < count; ++n) {
        const double rx = std::sqrt(xx[n]), ry = std::sqrt(yy[n]), v = std::max(variance[n], .001);
        const int left = std::max(0, int(std::ceil((cx[n] - rx - originX) / spacing)));
        const int right = std::min(cols - 1, int(std::floor((cx[n] + rx - originX) / spacing)));
        const int top = std::max(0, int(std::ceil((cy[n] - ry - originY) / spacing)));
        const int bottom = std::min(rows - 1, int(std::floor((cy[n] + ry - originY) / spacing)));
        for (int y = top; y <= bottom; ++y) {
            const double dy = originY + y * spacing - cy[n];
            for (int x = left, i = y * cols + left; x <= right; ++x, ++i) {
                const double dx = originX + x * spacing - cx[n];
                const double gx = invXX[n] * dx + invXY[n] * dy, gy = invXY[n] * dx + invYY[n] * dy;
                const double inside = 1 - dx * gx - dy * gy;
                if (inside <= 0)
                    continue;
                const double dz = std::sqrt(inside * v);
                const double surface = depth[n] + slopeX[n] * dx + slopeY[n] * dy + dz;
                const double delta = surface - z[i];
                if (delta < -8)
                    continue;
                const double nz = dz / v, nx = gx - slopeX[n] * nz, ny = gy - slopeY[n] * nz;
                const double norm = 1 / std::sqrt(nx * nx + ny * ny + nz * nz + 1e-12);
                const double direct = (nx * params[0] + ny * params[1] + nz * params[2]) * norm;
                const double edge = rim ? (nx * params[3] + ny * params[4] + nz * params[5]) * norm : 0;
                if (delta > 0) {
                    const double fade = delta > 8 ? 0 : std::exp(-delta / 1.6);
                    key[i] = float(key[i] * fade + direct);
                    weight[i] = float(weight[i] * fade + 1);
                    z[i] = float(surface);
                    if (rim)
                        back[i] = float(back[i] * fade + edge);
                } else {
                    const double fade = std::exp(delta / 1.6);
                    key[i] = float(key[i] + direct * fade);
                    weight[i] = float(weight[i] + fade);
                    if (rim)
                        back[i] = float(back[i] + edge * fade);
                }
            }
        }
    }

    // The four projected offsets are constant across the entire light map.
    const double xy = std::hypot(params[0], params[1]);
    struct Offset {
        int x, y;
        double depth;
    } offsets[4];
    for (int s = 0; s < 4; ++s) {
        const double d = (s + 1) * 4.5;
        offsets[s] = {int(std::floor(params[0] / xy * d / spacing + .5)),
                      int(std::floor(params[1] / xy * d / spacing + .5)), params[2] / xy * d};
    }
    for (int y = 0, i = 0; y < rows; ++y) {
        for (int x = 0; x < cols; ++x, ++i) {
            double occlusion = 0;
            if (weight[i]) {
                key[i] = float(double(key[i]) / weight[i]);
                if (rim)
                    back[i] = float(double(back[i]) / weight[i]);
                for (const auto &off : offsets) {
                    const int sx = x + off.x, sy = y + off.y;
                    if (sx < 0 || sy < 0 || sx >= cols || sy >= rows)
                        break;
                    const double diff = double(z[sy * cols + sx]) - z[i] - off.depth;
                    occlusion = std::max(occlusion, diff);
                }
            }
            shadow[i] = float(std::min(1., occlusion / 5));
            weight[i] = weight[i] ? 1.f : .0005f;
        }
    }

    // Three separable weighted box passes. Only one scanline of scratch is needed.
    auto blur = [&](float *field, double width) {
        const int radius = std::max(1, int(std::round(width / spacing)));
        auto pass = [&](int lines, int length, int pitch, int step) {
            for (int j = 0; j < lines; ++j) {
                const int base = j * pitch;
                double sum = 0, total = 0;
                for (int k = -radius; k < length; ++k) {
                    if (k + radius < length) {
                        const int i = base + (k + radius) * step;
                        sum += double(field[i]) * weight[i];
                        total += weight[i];
                    }
                    if (k > radius) {
                        const int i = base + (k - radius - 1) * step;
                        sum -= double(field[i]) * weight[i];
                        total -= weight[i];
                    }
                    if (k >= 0)
                        line[k] = total > .001 ? float(sum / total) : field[base + k * step];
                }
                for (int k = 0; k < length; ++k)
                    field[base + k * step] = line[k];
            }
        };
        for (int i = 0; i < 3; ++i) {
            pass(rows, cols, cols, 1);
            pass(cols, rows, 1, cols);
        }
    };
    blur(key, 3.4);
    blur(shadow, 2.2);
    if (rim)
        blur(back, 1.5);

    auto smooth = [](double value, double from, double to) {
        const double t = std::clamp((value - from) / (to - from), 0., 1.);
        return t * t * (3 - 2 * t);
    };
    auto channel = [](double value) -> unsigned char {
        // Uint8ClampedArray rounds a half to the nearest even integer.
        const double x = std::clamp(value, 0., 255.);
        const int whole = int(x);
        return static_cast<unsigned char>(whole + (x > whole + .5 || (x == whole + .5 && (whole & 1))));
    };
    for (int y = 0, i = 0; y < rows; ++y) {
        auto *pixel = rgba + y * stridePixels * 4;
        for (int x = 0; x < cols; ++x, ++i, pixel += 4) {
            const double shade = 1 - smooth(key[i], params[6], params[7]) + .75 * shadow[i];
            const double dark = params[8] * std::clamp(shade, 0., 1.);
            const double bright = params[9] * smooth(key[i], .6, 1) * (1. - shadow[i]);
            const double edge = rim ? params[10] * smooth(back[i], .12, .85) : 0;
            for (int c = 0; c < 3; ++c)
                pixel[c] = channel(127.5 * (1 - dark * (1 - params[11 + c] / 255)) +
                                   .5 * (bright * params[14 + c] + edge * params[17 + c]));
            pixel[3] = alpha; // 0 when writing command 21's packed RGBX instead of RGBA.
        }
    }
}
} // namespace petfx
