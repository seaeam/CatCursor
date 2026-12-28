#define NOMINMAX
#include <windows.h>
#include <shellapi.h>
#include <shellscalingapi.h>
#include <chrono>
#include <string>
#include <fstream>
#include <iterator>
#include <mmdeviceapi.h>
#include <endpointvolume.h>
#include "graphics.h"
#include "gait.h"
#include "cursor_dot.h"
#include "gestures.h"

constexpr double pi=3.141592653589793, tau=2*pi, interval=1./60;
double now(){
    using namespace std::chrono;
    static auto start=steady_clock::now();
    return duration<double>(steady_clock::now()-start).count();
}

// Sample only the default output level. Reconnect when the default endpoint changes.
struct OutputVolume {
    ComPtr<IMMDeviceEnumerator> devices;
    ComPtr<IAudioEndpointVolume> endpoint;
    std::wstring current;
    double nextCheck=0,nextDevice=0;
    float previous=-1;
    int change(double t){
        if(t<nextCheck)return 0;
        nextCheck=t+.1;
        if(t>=nextDevice){
            nextDevice=t+2;
            if(!devices && FAILED(CoCreateInstance(__uuidof(MMDeviceEnumerator),nullptr,
                CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&devices))))return 0;
            ComPtr<IMMDevice> device;
            LPWSTR id=nullptr;
            if(FAILED(devices->GetDefaultAudioEndpoint(eRender,eConsole,&device)) ||
               FAILED(device->GetId(&id))){
                endpoint.Reset();return 0;
            }
            if(!endpoint || current!=id){
                current=id;previous=-1;
                endpoint.Reset();
                device->Activate(__uuidof(IAudioEndpointVolume),CLSCTX_INPROC_SERVER,
                    nullptr,reinterpret_cast<void**>(endpoint.GetAddressOf()));
            }
            CoTaskMemFree(id);
        }
        float level;
        if(!endpoint || FAILED(endpoint->GetMasterVolumeLevelScalar(&level)))return 0;
        float old=previous;previous=level;
        return old<0 || std::abs(old-level)<.0001f ? 0 : (level>old?1:-1);
    }
};

struct Pet {
    Atlas atlas;
    Layer cat,yarn;
    HMONITOR screen=nullptr;
    RECT area{};
    double dpi=1,x=0,y=0,angle=-pi/4,angularSpeed=0,lastMove=0,actionTime=-10;
    double cursorVX=0,cursorVZ=0;
    double ballX=0,ballY=0,vx=0,vy=0,spin=0,released=-10,wake=-10;
    Shake shake;
    Gait gait;
    static constexpr double sleepAt=motion::sleepAfter+black_lieDown.duration*(1-sitAt);
    double wakeDuration=0,rollDirection=1,loadingSince=0;
    int size=95;
    bool orange=false,drag=false,dragYarn=false,loading=false;
    POINT last{};
    Clip action{};
    double duration=0;

    void play(Clip clip,double t){
        action=clip;duration=clip.duration;actionTime=t;lastMove=t;wake=-10;
    }
    void drop(double t){
        if(!drag)return;
        drag=false;if(dragYarn)released=t;lastMove=t;
    }
    static int frame(Clip c,double yaw,double progress){
        int d=(int(std::round(yaw*c.dirs/tau))%c.dirs+c.dirs)%c.dirs;
        return c.first+d*c.count+std::clamp(int(progress*c.count),0,c.count-1);
    }
    double render(POINT p,double t,double dt,bool busy){
        auto monitor=MonitorFromPoint(p,MONITOR_DEFAULTTONEAREST);
        bool changed=monitor!=screen;
        if(changed){
            screen=monitor;
            MONITORINFO info{};info.cbSize=sizeof(info);
            GetMonitorInfo(screen,&info);area=info.rcMonitor;
            UINT a=96,b=96;GetDpiForMonitor(screen,MDT_EFFECTIVE_DPI,&a,&b);
            dpi=a/96.;
        }
        double s=dpi*size/100.;
        if(changed){
            angle=-pi/4;angularSpeed=cursorVX=cursorVZ=0;gait={};
            x=p.x-motion::reach*s*std::sin(angle);
            y=p.y-motion::reach*s*motion::projection*std::cos(angle);
            last=p;lastMove=t;
            released=-10;vx=vy=0;shake={};
        }
        if(busy!=loading){
            loading=busy;
            loadingSince=lastMove=t;
            wake=-10;
            duration=0;
        }
        double dx=p.x-last.x,dy=p.y-last.y;
        if(t-lastMove>=motion::sleepAfter && !drag && !loading &&
           std::hypot(dx,dy)<=motion::wakePx*dpi){
            p=last;dx=dy=0;
        }
        if(dx||dy){
            if(t-lastMove>=sleepAt && !loading && !drag){
                wake=t;
                wakeDuration=std::hypot(dx,dy)>motion::runWakePx*dpi?motion::fastWake:black_wake.duration;
            }
            lastMove=t;
            if(!drag && !loading){
                auto gesture=shake.move(p.x/dpi,p.y/dpi,t);
                if(gesture==Shake::hard)play(black_spinFall,t);
                if(gesture==Shake::gentle)play(black_purr360,t);
            }
        }
        last=p;
        double quiet=t-lastMove;
        // Look ahead of a moving pointer. On reversal the target may otherwise
        // stay inside the reach radius and make the cat run backwards.
        const double weight=1-std::exp(-dt/.05);
        cursorVX+=(dx/dt-cursorVX)*weight;
        cursorVZ+=(dy/(dt*motion::projection)-cursorVZ)*weight;
        const double speed=std::hypot(cursorVX,cursorVZ);
        const double u=std::clamp((speed/s-150)/270,0.,1.);
        const double lead=std::min(1.6*motion::reach*s/std::max(speed,1.),
            motion::leadSlow+(motion::leadFast-motion::leadSlow)*u*u*(3-2*u));
        const double ax=p.x-x+cursorVX*lead,az=(p.y-y)/motion::projection+cursorVZ*lead;
        double desired=angle;
        if(std::hypot(ax,az)>.45*motion::reach*s)desired=std::atan2(ax,az);
        bool settling=quiet>motion::faceAfter&&!drag;
        if(settling)desired=-pi/4;
        const int steps=int(std::ceil(dt/.006));
        const double step=dt/steps;
        for(int i=0;i<steps;i++){
            const double error=std::remainder(desired-angle,tau);
            const double accel=motion::turn*(motion::turn*error-2*angularSpeed);
            angularSpeed=std::clamp(angularSpeed+accel*step,-motion::turnMax,motion::turnMax);
            angle=std::remainder(angle+angularSpeed*step,tau);
        }
        double gap=(drag?48:motion::reach)*s;
        double tx=p.x-gap*std::sin(angle),ty=p.y-gap*motion::projection*std::cos(angle);
        tx=std::clamp(tx,area.left+32*s,area.right-32*s);
        ty=std::clamp(ty,area.top+80*s,area.bottom-12*s);
        const double oldX=x,oldY=y;
        double distance=std::hypot(tx-x,ty-y)/s;
        double follow=1-std::exp(-dt/(drag?.035:motion::tow));
        x+=(tx-x)*follow;y+=(ty-y)*follow;
        if(distance<.3){x=tx;y=ty;}
        gait.step((x-oldX)/s,(y-oldY)/s,angle,dt,settling);
        Clip clip=gait.clip;
        double progress=gait.phase,hz=60;
        if(drag){
            clip=black_stretch;progress=std::fmod(t/clip.duration,1.);
        }else if(loading){
            clip=black_loading;progress=std::fmod((t-loadingSince)/clip.duration,1.);
        }else if(t-actionTime<duration){
            clip=action;progress=(t-actionTime)/duration;
            if(clip.first==black_roll.first && rollDirection<0)progress=1-progress;
            lastMove=t;
        }else if(t-wake<wakeDuration && distance<45){
            clip=black_wake;progress=(t-wake)/wakeDuration;lastMove=t;
        }else if(quiet>=sleepAt){
            clip=black_sleep;progress=std::fmod((quiet-sleepAt)/clip.duration,1.);hz=10;
        }else if(quiet>=motion::sleepAfter){
            clip=black_lieDown;progress=sitAt+(quiet-motion::sleepAfter)/clip.duration;hz=20;
        }else if(quiet>=motion::sitAfter){
            clip=black_sit;progress=(quiet-motion::sitAfter)/clip.duration;hz=12;
        }else if(quiet>.85 && clip.first==black_idle.first)hz=15;
        int id=frame(clip,angle,progress)+(orange?coatOffset:0);
        cat.show(atlas,id,s/2,x,y);
        if((drag && dragYarn) || t-released<.9){
            if(drag && dragYarn){
                vx=std::clamp(.65*vx+.35*dx/dt,-1100*s,1100*s);
                vy=std::clamp(.65*vy+.35*dy/dt,-1100*s,1100*s);
                ballX=p.x;ballY=p.y+16*s;
            }else{
                vx*=std::exp(-5*dt);vy*=std::exp(-5*dt);
                ballX+=vx*dt;ballY+=vy*dt;
            }
            spin=std::fmod(spin+std::hypot(vx,vy)*dt/(tau*17*s),1.);
            int alpha=drag && dragYarn?255:int(255*std::min(1.,(.9-t+released)*2));
            yarn.show(atlas,frame(ball,0,spin),s/2,ballX,ballY,alpha);
            hz=60;
        }else yarn.hide();
        return 1/hz;
    }
};

struct App {
    Pet pet;
    OutputVolume volume;
    CursorDot cursor;
    NOTIFYICONDATA tray{};
    HWND control=nullptr;
    HANDLE timer=nullptr;
    UINT taskbar=RegisterWindowMessage(L"TaskbarCreated");
    bool paused=false,held=false,dirty=true,quit=false,benchmark=false,failed=false;
    POINT down{};
    double fps=0;
    std::wstring prefs;
    void settings(bool save){
        if(save){
            std::ofstream file(prefs.c_str());
            file<<(pet.orange?"orange":"black")<<"\n"<<pet.size<<"\n"<<pet.dragYarn<<"\n";
        }else{
            std::ifstream file(prefs.c_str());
            std::string coat;int s;
            if(file>>coat>>s){
                pet.orange=coat=="orange";
                if(s==78)s=95; // Previous medium preset.
                if(s==55||s==95||s==116)pet.size=s;
                file>>pet.dragYarn;
            }
        }
    }
    void pause(){
        paused=!paused;held=pet.drag=false;
        if(paused){
            wcscpy_s(tray.szTip,L"猫猫光标 · 已暂停");
            Shell_NotifyIcon(NIM_MODIFY,&tray);
            cursor.set(0);pet.cat.hide();pet.yarn.hide();
            CancelWaitableTimer(timer);
        }else{
            pet.screen=nullptr;dirty=true;
        }
    }
    void menu(){
        HMENU m=CreatePopupMenu();
        auto add=[&](UINT id,const wchar_t* name,bool on=false){
            AppendMenu(m,MF_STRING|(on?MF_CHECKED:0),id,name);
        };
        add(1,L"黑猫",!pet.orange);add(2,L"橘猫",pet.orange);
        AppendMenu(m,MF_SEPARATOR,0,nullptr);
        add(55,L"小",pet.size==55);add(95,L"中",pet.size==95);add(116,L"大",pet.size==116);
        AppendMenu(m,MF_SEPARATOR,0,nullptr);
        add(6,L"拖动时推毛线球",pet.dragYarn);
        static const struct {const wchar_t* name;Clip clip;} previews[]={
            {L"站立",black_idle},{L"走路",black_walk},{L"奔跑",black_run},{L"坐下",black_sit},
            {L"趴下",black_lieDown},{L"睡觉",black_sleep},{L"醒来",black_wake},
            {L"左爪",black_pawLeft},{L"右爪",black_pawRight},{L"双爪",black_pawBoth},
            {L"转晕摔倒",black_spinFall},{L"开心转圈",black_purr360},{L"伸展",black_stretch},
            {L"叫一声",black_meow},{L"翻滚",black_roll}
        };
        HMENU clips=CreatePopupMenu();
        for(size_t i=0;i<std::size(previews);++i)AppendMenu(clips,MF_STRING,200+i,previews[i].name);
        AppendMenu(m,MF_POPUP|(paused?MF_GRAYED:0),reinterpret_cast<UINT_PTR>(clips),L"动作预览");
        AppendMenu(m,MF_SEPARATOR,0,nullptr);
        add(3,paused?L"恢复猫猫光标":L"暂停并恢复系统指针");add(4,L"退出");
        POINT p{};GetCursorPos(&p);SetForegroundWindow(control);
        int id=TrackPopupMenu(m,TPM_RETURNCMD|TPM_RIGHTBUTTON,p.x,p.y,0,control,nullptr);
        DestroyMenu(m);PostMessage(control,WM_NULL,0,0);
        if(id==3)pause();
        if(id==4)quit=true;
        if(id==1||id==2)pet.orange=id==2;
        if(id==55||id==95||id==116)pet.size=id;
        if(id==6)pet.dragYarn=!pet.dragYarn;
        if(id>=200 && size_t(id-200)<std::size(previews))pet.play(previews[id-200].clip,now());
        if(id==1||id==2||id==6||id==55||id==95||id==116)settings(true);
        dirty=true;
    }
    void input(HRAWINPUT h){
        if(paused||benchmark)return;
        RAWINPUT ri{};UINT len=sizeof(ri);
        if(GetRawInputData(h,RID_INPUT,&ri,&len,sizeof(RAWINPUTHEADER))==UINT(-1))return;
        auto& m=ri.data.mouse;
        auto f=m.usButtonFlags;
        if(!f&&!m.lLastX&&!m.lLastY)return;
        dirty=true;
        if(!f)return;
        double t=now();
        if(f&RI_MOUSE_LEFT_BUTTON_DOWN){
            GetCursorPos(&down);held=true;pet.play(black_pawLeft,t);
        }
        if(f&RI_MOUSE_LEFT_BUTTON_UP){held=false;pet.drop(t);cursor.set(1);}
        if(f&RI_MOUSE_RIGHT_BUTTON_DOWN)pet.play(black_pawRight,t);
        if(f&RI_MOUSE_MIDDLE_BUTTON_DOWN)pet.play(black_pawBoth,t);
        if(f&(RI_MOUSE_WHEEL|RI_MOUSE_HWHEEL)){
            pet.rollDirection=static_cast<SHORT>(m.usButtonData)>0?-1:1;
            if(pet.action.first!=black_roll.first || t-pet.actionTime>=black_roll.duration)
                pet.play(black_roll,t);
        }
    }
    static LRESULT CALLBACK proc(HWND w,UINT msg,WPARAM wp,LPARAM lp){
        auto self=reinterpret_cast<App*>(GetWindowLongPtr(w,GWLP_USERDATA));
        if(self)try{
            if(msg==WM_INPUT)self->input(reinterpret_cast<HRAWINPUT>(lp));
            if(msg==WM_DISPLAYCHANGE || (msg==WM_DPICHANGED && w==self->control))
                self->pet.screen=nullptr;
            if(msg==WM_APP+1){
                if(lp==WM_RBUTTONUP)self->menu();
                if(lp==WM_LBUTTONDBLCLK)self->pause();
            }
            if(msg==self->taskbar&&!self->benchmark)Shell_NotifyIcon(NIM_ADD,&self->tray);
            if(msg==WM_CLOSE||msg==WM_ENDSESSION){self->quit=true;return 0;}
        }catch(...){self->failed=self->quit=true;}
        return DefWindowProc(w,msg,wp,lp);
    }
    void init(HINSTANCE instance){
        pet.atlas.init();
        WNDCLASS cls{};
        cls.lpfnWndProc=proc;cls.hInstance=instance;cls.lpszClassName=L"CatCursor.Native";
        check(RegisterClass(&cls)!=0);
        auto window=[&](DWORD extra){
            HWND w=CreateWindowEx(WS_EX_TOOLWINDOW|extra,cls.lpszClassName,L"CatCursor",
                WS_POPUP,0,0,1,1,nullptr,nullptr,instance,nullptr);
            check(w!=nullptr);
            SetWindowLongPtr(w,GWLP_USERDATA,reinterpret_cast<LONG_PTR>(this));
            return w;
        };
        control=window(0);
        DWORD overlay=WS_EX_NOACTIVATE|WS_EX_TRANSPARENT|WS_EX_LAYERED|WS_EX_TOPMOST;
        pet.cat.hwnd=window(overlay);pet.yarn.hwnd=window(overlay);
        timer=CreateWaitableTimerEx(nullptr,nullptr,CREATE_WAITABLE_TIMER_HIGH_RESOLUTION,TIMER_ALL_ACCESS);
        if(!timer)timer=CreateWaitableTimer(nullptr,FALSE,nullptr);
        check(timer!=nullptr);
        wchar_t folder[MAX_PATH]{};
        GetEnvironmentVariable(L"LOCALAPPDATA",folder,MAX_PATH);
        prefs=std::wstring(folder)+L"\\CatCursor";
        CreateDirectory(prefs.c_str(),nullptr);prefs+=L"\\preferences.txt";
        settings(false);
        if(benchmark)return;
        cursor.init();
        RAWINPUTDEVICE mouse{1,2,RIDEV_INPUTSINK,control};
        check(RegisterRawInputDevices(&mouse,1,sizeof(mouse))!=FALSE);
        tray.cbSize=sizeof(tray);tray.hWnd=control;tray.uID=1;
        tray.uFlags=NIF_MESSAGE|NIF_ICON|NIF_TIP;tray.uCallbackMessage=WM_APP+1;
        tray.hIcon=LoadIcon(instance,MAKEINTRESOURCE(101));
        wcscpy_s(tray.szTip,L"猫猫光标");
        check(Shell_NotifyIcon(NIM_ADD,&tray)!=FALSE);
    }
    ~App(){
        cursor.set(0);
        if(tray.hWnd)Shell_NotifyIcon(NIM_DELETE,&tray);
        if(timer)CloseHandle(timer);
        for(auto w:{pet.cat.hwnd,pet.yarn.hwnd,control})if(w)DestroyWindow(w);
    }
    void run(){
        double last=-1,deadline=0,armed=-1,report=0,shortest=1;
        int frames=0,total=0;
        HANDLE waits[]{timer,cursor.guard};
        int count=benchmark?1:2;
        double start=now();
        while(!quit){
            MSG msg;
            for(int i=0;i<64 && PeekMessage(&msg,nullptr,0,0,PM_REMOVE);++i){
                TranslateMessage(&msg);DispatchMessage(&msg);
            }
            if(quit)break;
            double t=now();
            if(!paused){
                if(dirty){deadline=std::min(deadline,last+interval);dirty=false;}
                if(t>=deadline && t-last>=interval){
                    POINT p=pet.last;GetCursorPos(&p);
                    if(benchmark){
                        double u=t-start;
                        if(u>=10){
                            std::ofstream out("benchmark.txt");
                            out<<"seconds "<<u<<" frames "<<total<<" fps "<<total/u<<" minimum_interval_ms "<<shortest*1000<<"\n";
                            check(shortest>=interval && total>0);break;
                        }
                        p={LONG(700+350*sin(u*4)),LONG(600+210*sin(u*6))};
                        pet.dragYarn=true;pet.drag=u>=3&&u<6;
                        if(u>=6&&pet.released<0)pet.released=t;
                        pet.orange=u>=7;
                        if(u>=8&&pet.actionTime<0)pet.play(black_roll,t);
                    }else{
                        int change=volume.change(t);
                        if(change && !held && !pet.drag)pet.play(change>0?black_meow:black_softMeow,t);
                        if(held && !(GetAsyncKeyState(VK_LBUTTON)&0x8000)){
                            held=false;pet.drop(t);
                        }
                        if(held && std::hypot(p.x-down.x,p.y-down.y)>=3)pet.drag=true;
                    }
                    double dt=std::clamp(t-last,.001,.1);
                    double period=pet.render(p,t,dt,!benchmark && CursorDot::isBusy());
                    if(!benchmark)cursor.set(pet.drag && pet.dragYarn?2:1);
                    if(total)shortest=std::min(shortest,t-last);
                    ++total;++frames;last=t;deadline=t+std::max(interval,period);
                    if(!benchmark&&t-report>=2){
                        fps=frames/(t-report);frames=0;report=t;
                        swprintf_s(tray.szTip,L"猫猫光标 · %.1f FPS",fps);
                        Shell_NotifyIcon(NIM_MODIFY,&tray);
                    }
                }
                // Never catch up with a burst after a missed deadline.
                if(armed!=deadline){
                    LARGE_INTEGER due;
                    due.QuadPart=-std::max(1LL,(long long)std::ceil((deadline-now())*1e7));
                    check(SetWaitableTimer(timer,&due,0,nullptr,nullptr,FALSE)!=FALSE);
                    armed=deadline;
                }
            }else armed=-1;
            DWORD result=MsgWaitForMultipleObjectsEx(count,waits,INFINITE,QS_ALLINPUT,MWMO_INPUTAVAILABLE);
            if(result==WAIT_OBJECT_0)armed=-1;
            check(result!=WAIT_FAILED && (benchmark || result!=WAIT_OBJECT_0+1));
        }
        check(!failed);
    }
};

int WINAPI wWinMain(HINSTANCE instance,HINSTANCE,LPWSTR args,int){
    if(!wcsncmp(args,L"--guard ",8))return guardMain(args);
    if(!wcscmp(args,L"--restore"))return restoreScheme()?0:1;
    HANDLE single=CreateMutex(nullptr,FALSE,L"Local\\CatCursor.Windows");
    if(!single||GetLastError()==ERROR_ALREADY_EXISTS)return 2;
    if(FAILED(CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED)))return 1;
    int code=0;
    try{
        App app;
        app.benchmark=!wcscmp(args,L"--benchmark");
        app.init(instance);app.run();
    }catch(...){
        code=1;
        if(!*args)MessageBox(nullptr,L"猫猫光标运行失败，已尝试恢复系统指针。",L"猫猫光标",MB_ICONERROR);
    }
    CoUninitialize();CloseHandle(single);return code;
}
