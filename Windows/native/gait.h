#pragma once
#include <algorithm>
#include <cmath>
struct Clip {int first, dirs, count;double duration;};
#include "clips.h"

// Use travel in the model's ground plane. Screen-space Y is foreshortened,
// and sideways travel during a turn should not cycle the feet at full speed.
struct Gait {
    Clip clip=black_idle;
    double phase=0,speed=0,slow=0,fast=0;

    void step(double dx,double dy,double angle,double dt,bool settling){
        double vx=dx/dt,vz=dy/(dt*motion::projection);
        double s=std::sin(angle),c=std::cos(angle);
        double along=vx*s+vz*c,across=vx*c-vz*s;
        speed+=(std::hypot(along,.45*across)-speed)*(1-std::exp(-dt/.045));
        double pace=speed*std::hypot(s,.72*c);
        slow=pace<motion::walkOff?slow+dt:0;
        fast=pace>motion::runOn&&!settling?fast+dt:0;
        Clip next=clip;
        if(clip.first==black_run.first){
            if(pace<motion::runOff||settling)next=pace<motion::walkOn?black_idle:black_walk;
        }else if(fast>0 && (fast>=.07 || pace>=290))next=black_run;
        else if(slow>.05)next=black_idle;
        else if(pace>motion::walkOn)next=black_walk;

        if(next.first!=clip.first){
            const int i=std::clamp(int(phase*clip.count),0,clip.count-1);
            int start=0;
            if(next.first==black_walk.first)
                start=clip.first==black_run.first?motion::runToWalk[i]:motion::idleToWalk[i];
            if(next.first==black_run.first)
                start=clip.first==black_walk.first?motion::walkToRun[i]:motion::idleToRun[i];
            phase=double(start)/next.count;
            clip=next;
            return;
        }
        double rate=1/clip.duration;
        if(clip.first!=black_idle.first){
            bool running=clip.first==black_run.first;
            double stride=running?motion::runStride:motion::walkStride;
            double cap=running?motion::runRate:motion::walkRate;
            rate=std::abs(along)>.4*std::hypot(vx,vz)?std::clamp(along/stride,-cap,cap):0;
            if(running && rate>-.3 && rate<1.6)rate=1.6;
        }
        phase+=rate*dt;
        phase-=std::floor(phase);
    }
};
