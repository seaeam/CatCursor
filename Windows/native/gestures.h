#pragma once
#include <algorithm>
#include <cmath>

// Detect completed back-and-forth strokes in logical pixels, in any direction.
struct Shake {
    enum Result { none, gentle, hard };
    double start=0, span=0, peak=0, last=0, cooldown=0;
    double x=0,y=0,dx=0,dy=0;
    int fast=0,slow=0;
    Result move(double px,double py,double t) {
        if(!last || t-last>.35 || t<cooldown){
            x=px;y=py;start=last=t;dx=dy=span=peak=0;fast=slow=0;
            return none;
        }
        double dt=std::max(.001,t-last);
        last=t;
        Result result=none;
        const double length=std::hypot(dx,dy);
        if(length>=7 && (px-x)*dx+(py-y)*dy < -length*1.5) {
            double elapsed=std::max(.001,t-dt-start);
            double speed=length/elapsed;
            fast=length>=55 && peak>=1100 && speed>=420 && elapsed<=.25 ? fast+1 : 0;
            slow=length<=200 && elapsed>=.06 && elapsed<=.36 && speed>=40 && speed<1100 ? slow+1 : 0;
            span=slow==1?elapsed:span+elapsed;
            if(fast>=4)result=hard;
            else if(slow>=3 && span>=.45 && span<=2.6)result=gentle;
            if(result!=none)cooldown=t+(result==hard?3.6:2.6)+1.2;
            dx=dy=peak=0;start=t-dt;
        }
        dx+=px-x;dy+=py-y;
        peak=std::max(peak,std::hypot(px-x,py-y)/dt);
        x=px;y=py;
        return result;
    }
};
