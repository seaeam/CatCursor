// Compile with C++17 and the directory containing the generated clips.h.
#include <cassert>
#include "../Windows/native/gait.h"

int main() {
    for (int hz : {30,60,120}) {
        constexpr double side=1.5707963267948966;
        const double dt=1./hz;
        Gait gait;
        auto move=[&](double speed){
            gait.step(speed*dt,0,side,dt,false);
            assert(gait.phase>=0 && gait.phase<1);
        };
        for(int i=0;i<hz;i++)move(40);
        assert(gait.clip.first==black_walk.first);
        double start=gait.phase;
        for(int i=0;i<hz/2;i++)move(40);
        assert(std::abs(std::abs(gait.phase-start)-.5)<1e-6);
        for(int i=0;i<hz;i++)move(100);
        assert(gait.clip.first==black_walk.first);
        int before=int(gait.phase*black_walk.count);
        move(1000);
        for(int i=0;i<hz/5 && gait.clip.first!=black_run.first;i++){
            before=int(gait.phase*black_walk.count);
            move(1000);
        }
        assert(gait.clip.first==black_run.first);
        assert(gait.phase==double(motion::walkToRun[before])/black_run.count);
        for(int i=0;i<hz;i++)move(150);
        assert(gait.clip.first==black_run.first);
        for(int i=0;i<hz;i++)move(70);
        assert(gait.clip.first==black_walk.first);
        for(int i=0;i<hz;i++)move(-70);
        assert(gait.clip.first==black_walk.first);
        for(int i=0;i<hz;i++)move(0);
        assert(gait.clip.first==black_idle.first);
        for(int i=0;i<hz;i++)gait.step(0,100*dt*motion::projection,0,dt,false);
        assert(gait.clip.first==black_walk.first);
        assert(std::abs(gait.speed-100)<1e-5);
    }
}
