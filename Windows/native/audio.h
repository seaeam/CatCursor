#pragma once
#include "preferences.h"
#include <mmdeviceapi.h>
#include <endpointvolume.h>
#include <mmsystem.h>
#include <wrl/client.h>
#include <vector>
#include "sounds.h"
using Microsoft::WRL::ComPtr;
// Sample only the default output level. Reconnect when the default endpoint changes.
struct OutputVolume {
    ComPtr<IMMDeviceEnumerator> devices;
    ComPtr<IAudioEndpointVolume> endpoint;
    std::wstring current;
    double nextCheck = 0, nextDevice = 0;
    bool audible = true;
    float previous = -1;
    int change(double t) {
        if (t < nextCheck)
            return 0;
        nextCheck = t + .1;
        if (t >= nextDevice) {
            nextDevice = t + 2;
            if (!devices && FAILED(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr,
                                                    CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&devices))))
                return 0;
            ComPtr<IMMDevice> device;
            LPWSTR id = nullptr;
            if (FAILED(devices->GetDefaultAudioEndpoint(eRender, eConsole, &device)) ||
                FAILED(device->GetId(&id))) {
                endpoint.Reset();
                return 0;
            }
            if (!endpoint || current != id) {
                current = id;
                previous = -1;
                endpoint.Reset();
                device->Activate(__uuidof(IAudioEndpointVolume), CLSCTX_INPROC_SERVER, nullptr,
                                 reinterpret_cast<void **>(endpoint.GetAddressOf()));
            }
            CoTaskMemFree(id);
        }
        float level;
        if (!endpoint || FAILED(endpoint->GetMasterVolumeLevelScalar(&level)))
            return 0;
        BOOL muted = FALSE;
        endpoint->GetMute(&muted);
        audible = !muted && level > 0;
        float old = previous;
        previous = level;
        return old < 0 || std::abs(old - level) < .0001f ? 0 : (level > old ? 1 : -1);
    }
};

// Scale our own PCM samples only. Never change the system or session volume.
struct Voice {
    HWAVEOUT device = nullptr;
    WAVEHDR buffer{};
    std::vector<short> data;
    ~Voice() {
        stop();
        if (device)
            waveOutClose(device);
    }
    void stop() {
        if (!device || !buffer.lpData)
            return;
        waveOutReset(device);
        waveOutUnprepareHeader(device, &buffer, sizeof(buffer));
        buffer = {};
    }
    void play(const wstring &name, double gain, bool loop = false) {
        stop();
        if (gain <= 0)
            return;
        for (const auto &sample : samples)
            if (name == sample.name) {
                if (!device) {
                    WAVEFORMATEX format{
                        WAVE_FORMAT_PCM, 1, DWORD(sample.rate), DWORD(sample.rate * 2), 2, 16, 0};
                    if (waveOutOpen(&device, WAVE_MAPPER, &format, 0, 0, CALLBACK_NULL) != MMSYSERR_NOERROR)
                        return;
                }
                Resource sound(103);
                check(sample.offset + sample.length * 2 <= int(sound.size));
                auto pcm = reinterpret_cast<const short *>(sound.p + sample.offset);
                data.resize(sample.length);
                for (int i = 0; i < sample.length; i++)
                    data[i] = short(pcm[i] * gain);
                buffer.lpData = (char *)data.data();
                buffer.dwBufferLength = DWORD(data.size() * 2);
                if (loop) {
                    buffer.dwFlags = WHDR_BEGINLOOP | WHDR_ENDLOOP;
                    buffer.dwLoops = 10;
                }
                if (waveOutPrepareHeader(device, &buffer, sizeof(buffer)) == MMSYSERR_NOERROR)
                    waveOutWrite(device, &buffer, sizeof(buffer));
                else
                    buffer = {};
                return;
            }
    }
};
struct Sound {
    OutputVolume volume;
    Voice voice, turn;
    double last = -1;
    bool turning = false;
    void stop() {
        voice.stop();
        turn.stop();
        last = -1;
        turning = false;
    }
    void call(const Config &c, bool up) {
        double t = now();
        if (!c.sounds || c.paused || !volume.audible || t - last < (up ? .7 : .35))
            return;
        last = t;
        auto &a = animals[c.pet];
        voice.play(wstring(up ? a.up : a.down) + std::to_wstring(1 + rand() % (up ? a.sounds : 2)),
                   c.volume * .01);
    }
    void spin(const Config &c, bool active) {
        active = active && c.sounds && volume.audible;
        if (active == turning)
            return;
        turning = active;
        if (active)
            turn.play(animals[c.pet].happy, c.volume * .007, true);
        else
            turn.stop();
    }
};
