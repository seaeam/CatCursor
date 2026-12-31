#pragma once
#include "motion.h"
#include <atomic>
#include <chrono>
#include <fstream>
#include <filesystem>
#include <sstream>
#include <mutex>
#include <array>
#include <algorithm>

using std::wstring;
inline double now() {
    using namespace std::chrono;
    static const auto start = steady_clock::now();
    return duration<double>(steady_clock::now() - start).count();
}

constexpr int familyOf(int pet) {
    return animals[pet].family;
}
enum Marker { Paw, Dot, Arrow, Both };
constexpr const wchar_t *englishClips[] = {
    L"Stand",    L"Walk",      L"Run",       L"Sit",    L"Loading", L"Lie down", L"Sleep", L"Wake up",
    L"Left paw", L"Right paw", L"Both paws", L"Tumble", L"Spin",    L"Stretch",  L"Call",  L"Roll"};
inline std::string ascii(const wstring &s) {
    return std::string(s.begin(), s.end());
}
inline int petIndex(const wstring &key) {
    for (int i = 0; i < int(std::size(animals)); ++i)
        if (key == animals[i].key)
            return i;
    return -1;
}
struct Config {
    int pet = 0, size = 95, opacity = 100, volume = 60, pointer = Dot, hotkey = 0;
    bool yarn = false, shading = true, front = false, everywhere = true, captures = false, clicks = true,
         scroll = true, reactVolume = true, sounds = true, lowPower = false, icon = true;
    bool zh = PRIMARYLANGID(GetUserDefaultUILanguage()) == LANG_CHINESE;
    bool startup = false, paused = false, keyUnavailable = false, captureFailed = false;
    bool checkUpdates = true, installUpdates = false;
    long long nextUpdateCheck = 0;
    std::array<wstring, std::size(animals)> colors{}, stripes{};
    // The update fields have a fixed position in v0.1.1. Append new colours
    // by key so old builds and future additions can both read the same files.
    static constexpr int legacyColors = 12;
    const wchar_t *key() const { return animals[pet].key; }
    const wstring &tint() const { return colors[pet]; }
    bool isCat() const { return animals[pet].family == 0; }
    const FurOption *swatches() const {
        return pet == 0 ? catFur : pet == 1 ? tabbyFur : pet == 2 ? dogFur : otherFur;
    }
    int baseFur() const { return pet == 1 ? 0xee8e35 : animals[pet].ink; }
    wstring stripeMode() const {
        if (!stripes[pet].empty())
            return stripes[pet];
        const wstring k = key();
        return k == L"orange" || k == L"scottishFold" || k == L"munchkin" || k == L"bengal" ? L"auto" : L"off";
    }
    wstring style(int i) const {
        return stripes[i].empty() || animals[i].family != 0 ? colors[i] : colors[i] + L"|" + stripes[i];
    }
    static bool hex(const std::string &v) {
        return v.size() == 7 && v[0] == '#' &&
               v.find_first_not_of("0123456789ABCDEFabcdef", 1) == std::string::npos;
    }
    int rgb() const { return tint().empty() ? animals[pet].ink : int(wcstol(tint().c_str() + 1, nullptr, 16)); }
    const wchar_t *name(int i) const { return zh ? animals[i].zh : animals[i].en; }
    const wchar_t *tr(const wchar_t *cn, const wchar_t *en) const { return zh ? cn : en; }
    void read(std::istream &in) {
        std::string coat;
        int s;
        if (!(in >> coat >> s))
            return;
        pet = std::max(0, petIndex(wstring(coat.begin(), coat.end())));
        if (s == 55 || s == 116)
            size = s;
        in >> yarn >> shading >> front >> everywhere >> captures >> clicks >> scroll >> reactVolume >>
            sounds >> lowPower >> icon >> zh >> opacity >> volume >> pointer >> hotkey;
        // The three-line legacy format used 78 for its old medium preset.
        if (in && s >= 55 && s <= 116)
            size = s;
        opacity = std::clamp(opacity, 10, 100);
        volume = std::clamp(volume, 0, 100);
        pointer = std::clamp(pointer, 0, 3);
        hotkey = std::clamp(hotkey, 0, 3);
        auto readColor = [&](int i, const std::string &v) {
            if (hex(v))
                colors[i] = wstring(v.begin(), v.end());
        };
        colors.fill({});
        stripes.fill({});
        std::string value;
        for (int i = 0; i < legacyColors && (in >> value); ++i)
            readColor(i, value);
        // Older preference files end with the last coat colour.
        in >> checkUpdates >> installUpdates >> nextUpdateCheck;
        installUpdates = installUpdates && checkUpdates;
        while (in >> coat >> value) {
            if (coat.rfind("stripes.", 0) == 0) {
                int i = petIndex(wstring(coat.begin() + 8, coat.end()));
                if (i >= 0 && (value == "off" || value == "auto" || hex(value)))
                    stripes[i] = wstring(value.begin(), value.end());
                continue;
            }
            int i = petIndex(wstring(coat.begin(), coat.end()));
            if (i >= legacyColors)
                readColor(i, value);
        }
    }
    void write(std::ostream &out) const {
        // Keep the coat, scale and yarn settings of the original Windows build.
        out << ascii(key()) << '\n'
            << size << '\n'
            << yarn << '\n'
            << shading << ' ' << front << ' ' << everywhere << ' ' << captures << ' ' << clicks << ' '
            << scroll << ' ' << reactVolume << ' ' << sounds << ' ' << lowPower << ' ' << icon << ' ' << zh
            << ' ' << opacity << ' ' << volume << ' ' << pointer << ' ' << hotkey << '\n';
        for (int i = 0; i < legacyColors; ++i)
            out << (colors[i].empty() ? "-" : ascii(colors[i])) << '\n';
        out << checkUpdates << ' ' << installUpdates << ' ' << nextUpdateCheck << '\n';
        for (int i = legacyColors; i < int(colors.size()); ++i)
            if (!colors[i].empty())
                out << ascii(animals[i].key) << ' ' << ascii(colors[i]) << '\n';
        for (int i = 0; i < int(stripes.size()); ++i)
            if (!stripes[i].empty())
                out << "stripes." << ascii(animals[i].key) << ' ' << ascii(stripes[i]) << '\n';
    }
    bool importPet(Motion &engine, const wstring &json) {
        if (json.empty() || json.size() > 4096)
            return false;
        std::wistringstream in(engine.parse(json));
        wstring coat, color;
        bool light;
        int s, alpha;
        if (!(in >> coat >> color >> light >> s >> alpha))
            return false;
        int i = petIndex(coat);
        if (i < 0)
            return false;
        pet = i;
        colors[i] = color == L"-" ? L"" : color;
        stripes[i].clear();
        in >> stripes[i];
        shading = light;
        size = s;
        opacity = alpha;
        return true;
    }
    std::string preset() const {
        std::ostringstream out;
        out << "{\"coat\":\"" << ascii(key()) << "\",\"color\":\"" << ascii(tint())
            << "\",\"shading\":" << (shading ? "true" : "false") << ",\"scale\":" << size / 100.
            << ",\"opacity\":" << opacity / 100.;
        if (!stripes[pet].empty())
            out << ",\"stripes\":\"" << ascii(stripes[pet]) << "\"";
        out << "}\n";
        return out.str();
    }
};

constexpr UINT trayEvent = WM_APP + 1, changed = WM_APP + 2, reopen = WM_APP + 3, refresh = WM_APP + 4,
               playCall = WM_APP + 5, stopPanel = WM_APP + 6, failedPanel = WM_APP + 7;
constexpr UINT showUpdates = WM_APP + 9, updateDone = WM_APP + 10;
struct Shared {
    std::mutex lock;
    Config config;
    HWND control = nullptr;
    std::atomic<HWND> window{nullptr};
    std::atomic<bool> stopping{false};
    std::atomic<bool> updateAvailable{false};
    // Coalesce high-frequency slider updates without an older desktop
    // acknowledgement overwriting a newer value from the panel.
    bool pending = false;
    void publish(const Config &v) {
        std::lock_guard<std::mutex> hold(lock);
        config = v;
        if (!pending)
            pending = PostMessage(control, changed, 0, 0) != FALSE;
    }
    Config consume() {
        std::lock_guard<std::mutex> hold(lock);
        pending = false;
        return config;
    }
    Config snapshot() {
        std::lock_guard<std::mutex> hold(lock);
        return config;
    }
    void store(const Config &v) {
        std::lock_guard<std::mutex> hold(lock);
        if (!pending)
            config = v;
    }
};
