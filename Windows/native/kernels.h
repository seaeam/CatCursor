#pragma once
#include "field.h"
#include "lighting.h"
#include "contours.h"

namespace jsrt {
// Only the embedded motion script has access to these calls. Each typed
// array remains rooted by the argument list until the callback returns.
struct KernelArgs {
    Ref *args;
    int count;

    double number(int index) const {
        check(index < count);
        double n;
        check(!JsNumberToDouble(args[index], &n) && std::isfinite(n));
        return n;
    }
    static int integer(double n, int limit) {
        check(n >= 0 && n <= limit && int(n) == n);
        return int(n);
    }
    template <class T> T *array(int index, int needed, int *capacity = nullptr) const {
        check(index < count);
        unsigned char *data;
        unsigned bytes;
        int kind, stride;
        check(!JsGetTypedArrayStorage(args[index], &data, &bytes, &kind, &stride));
        check(stride == int(sizeof(T)) && bytes / sizeof(T) >= size_t(needed));
        if (capacity)
            *capacity = int(bytes / sizeof(T));
        return reinterpret_cast<T *>(data);
    }
    static int gridSize(const double *p) { return integer(p[0], 4096) * integer(p[1], 4096); }
    int dispatch() const {
        using petfx::Field;
        constexpr int shapes = Field::shapes;
        switch (integer(number(0), 5)) {
        case 0: {
            Field f{};
            f.params = array<double>(1, 31);
            integer(f.params[30], shapes);
            const int size = gridSize(f.params);
            f.ops = array<double>(2, integer(f.params[13], 4096) * 5);
            f.support = array<double>(3, shapes * Field::directions);
            f.cosine = array<double>(4, Field::directions);
            f.sine = array<double>(5, Field::directions);
            f.cx = array<double>(6, shapes);
            f.cy = array<double>(7, shapes);
            f.xx = array<double>(8, shapes);
            f.xy = array<double>(9, shapes);
            f.yy = array<double>(10, shapes);
            for (int i = 0; i < 10; ++i)
                f.parts[i] = array<float>(11 + i, size);
            f.sum = array<float>(21, size);
            f.raw = array<float>(22, size);
            f.tmp = array<float>(23, size);
            check(f.build());
            break;
        }
        case 1: {
            const double *grid = array<double>(1, 5);
            const int size = gridSize(grid);
            auto owners = array<signed char>(2, size);
            const int n = integer(number(3), shapes);
            auto a = [&](int i) { return array<double>(i, n); };
            petfx::Shapes scene{array<unsigned char>(4, n),
                                a(5),
                                a(6),
                                a(7),
                                a(8),
                                a(9),
                                a(10),
                                a(11),
                                a(12),
                                a(13),
                                a(14),
                                n};
            const float *surfaces[9];
            for (int i = 0; i < 9; ++i)
                surfaces[i] = array<float>(15 + i, size);
            scene.visibility(grid, surfaces, owners);
            break;
        }
        case 2: {
            const int size = integer(number(1), 4096 * 4096), legs = integer(number(5), 4);
            const float *surfaces[5];
            for (int i = 0; i <= legs; ++i)
                surfaces[i] = array<float>(6 + i, size);
            petfx::mask(size, array<signed char>(2, size), array<float>(3, size), integer(number(4), 9), legs,
                        surfaces);
            break;
        }
        case 3: {
            const double *info = array<double>(1, 12);
            const float *values = array<float>(2, gridSize(info));
            int capacity;
            auto out = array<double>(3, 0, &capacity);
            integer(info[11], capacity);
            const int end = petfx::trace(info, values, out, capacity);
            check(end >= -1);
            return end;
        }
        case 4: {
            const int n = integer(number(1), shapes), w = integer(number(16), 4096),
                      h = integer(number(17), 4096);
            const int offset = integer(number(20), INT_MAX / 8), slots = (w * h + 1) / 2;
            double *dest = array<double>(19, offset + slots) + offset;
            if (slots)
                dest[slots - 1] = 0;
            auto a = [&](int i) { return array<double>(i, n); };
            petfx::light(n, a(2), a(3), a(4), a(5), a(6), a(7), a(8), a(9), a(10), a(11), a(12), number(13),
                         number(14), number(15), w, h, array<double>(18, 20),
                         reinterpret_cast<unsigned char *>(dest), w, 0);
            break;
        }
        case 5: {
            int length;
            const auto p = array<double>(1, 2, &length);
            check(length % 2 == 0 && length < INT_MAX / 5);
            const int offset = integer(number(3), INT_MAX / 8);
            auto d = array<double>(2, offset + 4 + 5 * (length / 2)) + offset;
            *d++ = 8;
            *d++ = (p[length - 2] + p[0]) * .5;
            *d++ = (p[length - 1] + p[1]) * .5;
            for (int j = 0; j < length; j += 2) {
                const int k = j + 2 == length ? 0 : j + 2;
                *d++ = 11;
                *d++ = p[j];
                *d++ = p[j + 1];
                *d++ = (p[j] + p[k]) * .5;
                *d++ = (p[j + 1] + p[k + 1]) * .5;
            }
            *d = 10;
            break;
        }
        }
        return 0;
    }
};
inline Ref CALLBACK runKernel(Ref, bool, Ref *args, unsigned short count, void *) {
    Ref value = nullptr;
    try {
        const int result = KernelArgs{args + 1, int(count) - 1}.dispatch();
        verify(JsDoubleToNumber(result, &value));
    } catch (...) {
        // Never unwind a C++ exception through Chakra's callback.
        constexpr wchar_t message[] = L"Invalid motion kernel arguments";
        if (!JsPointerToString(message, std::size(message) - 1, &value))
            JsSetException(value);
        return nullptr;
    }
    return value;
}
} // namespace jsrt
