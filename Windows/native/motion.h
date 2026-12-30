#pragma once
#include <windows.h>
#include <stdexcept>
#include <string>
#include <type_traits>
#include "catalog.h"

inline void check(bool ok) {
    if (!ok)
        throw std::runtime_error("Windows operation failed");
}
inline std::wstring wide(const char *s, int n) {
    int count = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s, n, nullptr, 0);
    if (count <= 0)
        return {};
    std::wstring result(count, 0);
    MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s, n, result.data(), count);
    return result;
}
struct Resource {
    BYTE *p;
    DWORD size;
    explicit Resource(int id) {
        auto r = FindResource(nullptr, MAKEINTRESOURCE(id), RT_RCDATA);
        check(r != nullptr);
        size = SizeofResource(nullptr, r);
        p = static_cast<BYTE *>(LockResource(LoadResource(nullptr, r)));
        check(p && size);
    }
};

// The Windows SDK's Edge JSRT ABI, also available in MinGW's libchakrart.
// Only bundled scripts are executable. External data is passed as string values.
namespace jsrt {
using Ref = void *;
using Callback = Ref(CALLBACK *)(Ref, bool, Ref *, unsigned short, void *);
extern "C" {
#define JS(name, ...) __declspec(dllimport) int WINAPI Js##name(__VA_ARGS__)
JS(CreateRuntime, unsigned, void *, Ref *);
JS(CreateContext, Ref, Ref *);
JS(SetCurrentContext, Ref);
JS(GetGlobalObject, Ref *);
JS(RunScript, const wchar_t *, uintptr_t, const wchar_t *, Ref *);
JS(GetPropertyIdFromName, const wchar_t *, Ref *);
JS(GetProperty, Ref, Ref, Ref *);
JS(SetProperty, Ref, Ref, Ref, bool);
JS(CreateFunction, Callback, void *, Ref *);
JS(NumberToDouble, Ref, double *);
JS(SetException, Ref);
JS(CallFunction, Ref, Ref *, unsigned short, Ref *);
JS(DoubleToNumber, double, Ref *);
JS(PointerToString, const wchar_t *, size_t, Ref *);
JS(StringToPointer, Ref, const wchar_t **, size_t *);
JS(GetTypedArrayStorage, Ref, unsigned char **, unsigned *, int *, int *);
JS(GetAndClearException, Ref *);
JS(ConvertValueToString, Ref, Ref *);
JS(AddRef, Ref, unsigned *);
JS(Release, Ref, unsigned *);
JS(DisposeRuntime, Ref);
#undef JS
}
inline void verify(int code) {
    if (!code)
        return;
    Ref e = nullptr, s = nullptr;
    const wchar_t *message = nullptr;
    size_t length = 0;
    std::string error = "JSRT " + std::to_string(code);
    if (!JsGetAndClearException(&e) && !JsConvertValueToString(e, &s) &&
        !JsStringToPointer(s, &message, &length)) {
        error += ": ";
        for (size_t i = 0; i < length; i++)
            error += char(message[i]);
    }
    throw std::runtime_error(error);
}
} // namespace jsrt

#include "kernels.h"

namespace jsrt {
struct Engine {
    Ref runtime = nullptr, context = nullptr, global = nullptr, dispatch = nullptr;
    Engine() = default;
    Engine(const Engine &) = delete;
    ~Engine() {
        if (!runtime)
            return;
        if (dispatch)
            JsRelease(dispatch, nullptr);
        JsSetCurrentContext(nullptr);
        if (context)
            JsRelease(context, nullptr);
        JsDisposeRuntime(runtime);
    }
    void init(int resource = 102, const wchar_t *entry = L"dispatch") {
        verify(JsCreateRuntime(0, nullptr, &runtime));
        verify(JsCreateContext(runtime, &context));
        verify(JsAddRef(context, nullptr));
        verify(JsSetCurrentContext(context));
        verify(JsGetGlobalObject(&global));
        if (resource == 102) {
            Ref fn, name;
            verify(JsCreateFunction(runKernel, nullptr, &fn));
            verify(JsGetPropertyIdFromName(L"petKernel", &name));
            verify(JsSetProperty(global, name, fn, true));
        }
        Resource script(resource);
        auto source = wide((const char *)script.p, script.size);
        Ref result = nullptr, id = nullptr;
        verify(JsRunScript(source.c_str(), 0, resource == 102 ? L"motion.js" : L"updates.js", &result));
        verify(JsGetPropertyIdFromName(entry, &id));
        verify(JsGetProperty(global, id, &dispatch));
        verify(JsAddRef(dispatch, nullptr));
    }
    static Ref arg(double n) {
        Ref r;
        verify(JsDoubleToNumber(n, &r));
        return r;
    }
    static Ref arg(const wchar_t *s) {
        Ref r;
        verify(JsPointerToString(s, wcslen(s), &r));
        return r;
    }
    static Ref arg(const std::wstring &s) {
        Ref r;
        verify(JsPointerToString(s.data(), s.size(), &r));
        return r;
    }
    template <typename... A> Ref call(const A &...a) {
        Ref args[] = {global, arg(a)...}, result = nullptr;
        verify(JsCallFunction(dispatch, args, (unsigned short)std::size(args), &result));
        return result;
    }
    // Geometry owns the buffers until the next call on this thread.
    template <typename... A> const double *frame(int op, const A &...a) {
        return commands(call(op, a...));
    }
    static const double *commands(Ref result) {
        BYTE *data = nullptr;
        unsigned bytes = 0;
        int kind = 0, element = 0;
        verify(JsGetTypedArrayStorage(result, &data, &bytes, &kind, &element));
        auto d = reinterpret_cast<const double *>(data);
        check(element == 8 && bytes >= 40 && d[0] >= 5 && d[0] <= bytes / 8);
        return d;
    }
    std::wstring parse(const std::wstring &json) {
        const wchar_t *p = nullptr;
        size_t n = 0;
        verify(JsStringToPointer(call(6, json), &p, &n));
        return {p, n};
    }
};
} // namespace jsrt
using Motion = jsrt::Engine;
