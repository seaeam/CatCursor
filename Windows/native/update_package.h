#pragma once
#include "motion.h"
#include <bcrypt.h>
#include <winhttp.h>
#include <memory>
#include <sstream>
#include <vector>

namespace updates {
using std::wstring;
#if defined(_M_ARM64) || defined(__aarch64__)
constexpr auto filename = L"CatCursor-Windows-arm64.exe";
constexpr WORD machine = IMAGE_FILE_MACHINE_ARM64;
#elif defined(_WIN64)
constexpr auto filename = L"CatCursor-Windows-x64.exe";
constexpr WORD machine = IMAGE_FILE_MACHINE_AMD64;
#else
constexpr auto filename = L"CatCursor-Windows-x86.exe";
constexpr WORD machine = IMAGE_FILE_MACHINE_I386;
#endif

inline wstring executable() {
    wchar_t path[MAX_PATH]{};
    auto length = GetModuleFileName(nullptr, path, MAX_PATH);
    check(length && length < MAX_PATH);
    return path;
}
inline wstring version(const wstring &path) {
    DWORD ignored = 0;
    std::vector<BYTE> info(GetFileVersionInfoSize(path.c_str(), &ignored));
    if (info.empty() || !GetFileVersionInfo(path.c_str(), 0, DWORD(info.size()), info.data()))
        return {};
    auto field = [&](const wchar_t *key) -> wstring {
        void *value = nullptr;
        UINT n = 0;
        if (!VerQueryValue(info.data(), key, &value, &n) || !n)
            return {};
        return wstring(static_cast<wchar_t *>(value), n - 1);
    };
    if (field(L"\\StringFileInfo\\040904b0\\ProductName") != L"CatCursor")
        return {};
    return field(L"\\StringFileInfo\\040904b0\\ProductVersion");
}
inline const wstring &current() {
    static const wstring installed = version(executable());
    return installed;
}
inline std::vector<BYTE> fetch(const wchar_t *host, const wstring &path, size_t limit, bool asset) {
    using Internet = std::unique_ptr<void, decltype(&WinHttpCloseHandle)>;
    Internet session(WinHttpOpen(L"CatCursor", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, nullptr, nullptr, 0),
                     WinHttpCloseHandle);
    check(session && WinHttpSetTimeouts(session.get(), 10000, 10000, 15000, 15000));
    Internet connection(WinHttpConnect(session.get(), host, INTERNET_DEFAULT_HTTPS_PORT, 0),
                        WinHttpCloseHandle);
    check(bool(connection));
    Internet request(WinHttpOpenRequest(connection.get(), L"GET", path.c_str(), nullptr, nullptr, nullptr,
                                        WINHTTP_FLAG_SECURE | WINHTTP_FLAG_REFRESH), WinHttpCloseHandle);
    DWORD redirects = asset ? WINHTTP_OPTION_REDIRECT_POLICY_DISALLOW_HTTPS_TO_HTTP
                            : WINHTTP_OPTION_REDIRECT_POLICY_NEVER;
    check(request && WinHttpSetOption(request.get(), WINHTTP_OPTION_REDIRECT_POLICY, &redirects,
                                      sizeof(redirects)));
    check(WinHttpSendRequest(request.get(), nullptr, 0, nullptr, 0, 0, 0) &&
          WinHttpReceiveResponse(request.get(), nullptr));
    DWORD status = 0, bytes = sizeof(status);
    check(WinHttpQueryHeaders(request.get(), WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                              nullptr, &status, &bytes, nullptr) && status == 200);
    std::vector<BYTE> data;
    BYTE buffer[32768];
    for (;;) {
        DWORD n = 0;
        check(WinHttpReadData(request.get(), buffer, sizeof(buffer), &n) != FALSE);
        if (!n)
            return data;
        check(data.size() + n <= limit);
        data.insert(data.end(), buffer, buffer + n);
    }
}

struct Package {
    wstring tag, digest;
    DWORD size = 0;

    static Package select(const wstring &json, const wstring &installed) {
        jsrt::Engine parser;
        parser.init(105, L"selectUpdate");
        const wchar_t *data = nullptr;
        size_t n = 0;
        jsrt::verify(jsrt::JsStringToPointer(parser.call(json, installed, filename), &data, &n));
        wstring result(data, n);
        if (result == L"current")
            return {};
        Package p;
        std::wistringstream in(result);
        check(bool(in >> p.tag >> p.size >> p.digest));
        return p;
    }
    static Package latest() {
        auto data = fetch(L"api.github.com", L"/repos/seaeam/CatCursor/releases/latest", 1024*1024, false);
        return select(wide(reinterpret_cast<const char *>(data.data()), int(data.size())), current());
    }
    void verify(std::vector<BYTE> &data) const {
        check(data.size() == size && size >= sizeof(IMAGE_DOS_HEADER));
        IMAGE_DOS_HEADER dos;
        memcpy(&dos, data.data(), sizeof(dos));
        check(dos.e_magic == IMAGE_DOS_SIGNATURE && dos.e_lfanew > 0 && DWORD(dos.e_lfanew) <= size - 6);
        DWORD signature;
        WORD arch;
        memcpy(&signature, data.data() + dos.e_lfanew, 4);
        memcpy(&arch, data.data() + dos.e_lfanew + 4, 2);
        check(signature == IMAGE_NT_SIGNATURE && arch == machine);
        BCRYPT_ALG_HANDLE provider = nullptr;
        check(BCryptOpenAlgorithmProvider(&provider, BCRYPT_SHA256_ALGORITHM, nullptr, 0) == 0);
        BYTE hash[32]{};
        auto status = BCryptHash(provider, nullptr, 0, data.data(), size, hash, sizeof(hash));
        BCryptCloseAlgorithmProvider(provider, 0);
        check(status == 0);
        wstring hex;
        for (BYTE b : hash) {
            hex += L"0123456789abcdef"[b >> 4];
            hex += L"0123456789abcdef"[b & 15];
        }
        check(hex == digest);
    }
    std::vector<BYTE> download() const {
        auto data = fetch(L"github.com", L"/seaeam/CatCursor/releases/download/v" + tag + L"/" + filename,
                          size, true);
        verify(data);
        return data;
    }
};

// Rename the running image on the same volume. The pointer guard still has
// it mapped, so the replacement waits for shutdown before removing it.
inline wstring backup(const wstring &path, DWORD pid) {
    return path + L".previous-" + std::to_wstring(pid);
}
inline void install(const Package &package, const std::vector<BYTE> &data, bool paused) {
    const auto path = executable(), old = backup(path, GetCurrentProcessId()), temp = old + L".tmp.exe";
    check(version(path) == current());
    HANDLE file = CreateFile(temp.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_NEW, FILE_ATTRIBUTE_NORMAL,
                             nullptr);
    check(file != INVALID_HANDLE_VALUE);
    DWORD n = 0;
    bool ok = WriteFile(file, data.data(), DWORD(data.size()), &n, nullptr) && n == data.size()
              && FlushFileBuffers(file);
    CloseHandle(file);
    if (!ok || version(temp) != package.tag || !MoveFile(path.c_str(), old.c_str())) {
        DeleteFile(temp.c_str());
        check(false);
    }
    bool moved = MoveFile(temp.c_str(), path.c_str()) != FALSE;
    wstring command = L"\"" + path + L"\" --updated " + std::to_wstring(GetCurrentProcessId()) +
                      (paused ? L" 1" : L" 0");
    STARTUPINFO info{};
    info.cb = sizeof(info);
    PROCESS_INFORMATION child{};
    if (!moved || !CreateProcess(path.c_str(), command.data(), nullptr, nullptr, FALSE, 0, nullptr,
                                 nullptr, &info, &child)) {
        if (moved)
            MoveFile(path.c_str(), temp.c_str());
        MoveFile(old.c_str(), path.c_str());
        DeleteFile(temp.c_str());
        check(false);
    }
    CloseHandle(child.hThread);
    CloseHandle(child.hProcess);
}
inline bool finish(DWORD pid) {
    HANDLE parent = OpenProcess(SYNCHRONIZE, FALSE, pid);
    if (parent) {
        auto result = WaitForSingleObject(parent, 30000);
        CloseHandle(parent);
        if (result != WAIT_OBJECT_0)
            return false;
    }
    auto old = backup(executable(), pid);
    if (!version(old).empty())
        for (int i = 0; i < 50 && !DeleteFile(old.c_str()); ++i)
            Sleep(50);
    return true;
}
} // namespace updates
