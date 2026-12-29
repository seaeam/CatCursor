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
    return pet < 2 ? 0 : pet < 6 ? 1 : pet == 6 ? 2 : pet < 9 ? 3 : 4;
}
constexpr int sizes[] = {55, 95, 116};
enum Marker { Paw, Dot, Arrow, Both };
constexpr int inks[] = {0x050505, 0xb4520f, 0x93603c, 0x9c8260, 0x050505, 0xda9a40,
                        0x302542, 0xda9a40, 0x78828f, 0xdb6224, 0xaf4729, 0xf15f41};
constexpr const wchar_t *englishPets[] = {L"Shorthair", L"Tabby",  L"Brown dog", L"Pug",
                                          L"Dachshund", L"Golden", L"Spider",    L"Hamster",
                                          L"Rabbit",    L"Fox",    L"Red panda", L"Crab"};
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
    std::array<wstring, std::size(animals)> colors{};
    const wchar_t *key() const { return animals[pet].key; }
    const wstring &tint() const { return colors[pet]; }
    int rgb() const { return tint().empty() ? inks[pet] : int(wcstol(tint().c_str() + 1, nullptr, 16)); }
    const wchar_t *name(int i) const { return zh ? animals[i].zh : englishPets[i]; }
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
        opacity = std::clamp(opacity, 10, 100);
        volume = std::clamp(volume, 0, 100);
        pointer = std::clamp(pointer, 0, 3);
        hotkey = std::clamp(hotkey, 0, 3);
        for (auto &color : colors) {
            std::string v;
            if (!(in >> v))
                break;
            if (v.size() == 7 && v[0] == '#' &&
                v.find_first_not_of("0123456789ABCDEFabcdef", 1) == std::string::npos)
                color = wstring(v.begin(), v.end());
        }
        // Older preference files end with the last coat colour.
        in >> checkUpdates >> installUpdates >> nextUpdateCheck;
        installUpdates = installUpdates && checkUpdates;
    }
    void write(std::ostream &out) const {
        // Keep the coat, scale and yarn settings of the original Windows build.
        out << ascii(key()) << '\n'
            << size << '\n'
            << yarn << '\n'
            << shading << ' ' << front << ' ' << everywhere << ' ' << captures << ' ' << clicks << ' '
            << scroll << ' ' << reactVolume << ' ' << sounds << ' ' << lowPower << ' ' << icon << ' ' << zh
            << ' ' << opacity << ' ' << volume << ' ' << pointer << ' ' << hotkey << '\n';
        for (const auto &c : colors)
            out << (c.empty() ? "-" : ascii(c)) << '\n';
        out << checkUpdates << ' ' << installUpdates << ' ' << nextUpdateCheck << '\n';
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
        shading = light;
        size = s;
        opacity = alpha;
        return true;
    }
    std::string preset() const {
        std::ostringstream out;
        out << "{\"coat\":\"" << ascii(key()) << "\",\"color\":\"" << ascii(tint())
            << "\",\"shading\":" << (shading ? "true" : "false") << ",\"scale\":" << size / 100.
            << ",\"opacity\":" << opacity / 100. << "}\n";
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
