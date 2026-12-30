'use strict';

// A pet owns its performance. The controller still owns time, the pointer,
// queued clicks and transitions. All distances below are in rig coordinates
// (+y up, +z forward, +x the pet's left). Angles are in radians.
function registerPetMotion(rig, models) {
    const lib = CatClips;
    const {TAU, sin, cos, bump, win, mix, clamp, ss, frac, clone} = lib.tools;
    const {abs, max, min} = Math;
    const base = {};
    for (const name of lib.names) base[name] = lib.clips[name].pose;
    const baseStretch = lib.stretchAt;
    const programs = {};
    const feet = ['legBL','legBR','legFL','legFR'];

    // The first four-legged models use the original 21-unit reach. Wings,
    // claws and the two tiny mammals have their own contact geometry.
    function pawReach(spec) {
        if (spec) return spec.leg || 0;
        return ['crab','spider','rabbit','hamster'].includes(rig.coat) ? 0 : 21;
    }

    // The follow controller measures lateral acceleration in the animal's
    // frame. A negative response lets the tail lag a change of heading.
    for (const [key,swish] of Object.entries({
        cat:-1.24,dog:-1.04,pug:-.19,dachshund:-.98,golden:-1.22,fox:-1.29,panda:-1.31
    })) {
        const own=lib.own[key] || (lib.own[key]={});
        own.swish=swish;
    }

    // Periodic beats with zero speed at both extremes. sin and cos take turns.
    const swell = t => .5-.5*cos(t);
    function bow(p,down,forward=0) {
        p.head.y-=down;
        p.head.z+=forward;
        p.chest.y-=down*.55;
        p.chest.z+=forward*.46;
    }
    function lean(p,x,tilt=0) {
        p.head.x+=x;
        p.chest.x+=x*.63;
        p.pelvis.x+=x*.24;
        p.head.roll+=tilt;
        p.chest.roll+=tilt*.46;
    }
    function look(p,yaw,pitch=0,roll=0) {
        p.head.yaw+=yaw;
        p.head.pitch+=pitch;
        p.head.roll+=roll;
        p.eyes.lookX=clamp(p.eyes.lookX+yaw*1.2,-1,1);
        p.eyes.lookY=clamp(p.eyes.lookY-pitch,-1,1);
    }
    function ears(p,pitch,spread=0) {
        p.earL.pitch+=pitch;
        p.earR.pitch+=pitch;
        p.earL.splay+=spread;
        p.earR.splay+=spread;
    }
    function paw(p,side,w,x,y,z,curl=.55) {
        const q=side>0 ? p.legFL : p.legFR;
        q.x=mix(q.x,side*x,w);
        q.y=mix(q.y,y,w);
        q.z=mix(q.z,z,w);
        q.curl=mix(q.curl,curl,w);
    }
    function pair(p,...args) {
        paw(p,1,...args);
        paw(p,-1,...args);
    }
    function lift(p,height) {
        p.root.y+=height;
        p.shadow.scale*=1-.012*height;
        p.shadow.alpha*=1-.021*height;
    }
    // During a bound the shoulders start to rise before the last toes
    // leave the ground. Transfer that part of the rise from the root to
    // the spine and swinging legs, leaving the supporting foot in place.
    function pushOff(p) {
        const gap=min(p.legBL.y,p.legBR.y,p.legFL.y,p.legFR.y);
        const shift=p.root.y*(1-ss(0,3,gap));
        if (!shift) return;
        const rise=shift/p.root.squash;
        p.root.y-=shift;
        p.pelvis.y+=rise;
        p.chest.y+=rise;
        p.head.y+=rise;
        for (const id of feet) p[id].y+=rise*ss(0,3,p[id].y);
    }
    function wag(p,phase,swing,lag=.13) {
        p.tail.side+=swing*sin(phase);
        p.tail.curlSide+=swing*1.42*sin(phase-lag);
    }

    // Tail angles are relative to the pelvis. A greeting starts at the
    // root before the first step. The tip catches up later and is the
    // last part to relax, even when the pet spins through the front view.
    function flag(p,t,lift,up,side,bend) {
        const root=ss(0,.128,t)*(1-ss(.84,.976,t));
        const tip=ss(.027,.165,t)*(1-ss(.881,1,t));
        const tail=p.tail;
        tail.lift=mix(tail.lift,lift,root);
        tail.side=mix(tail.side,side,root);
        tail.curlUp=mix(tail.curlUp,up,tip);
        tail.curlSide=mix(tail.curlSide,bend,tip);
        tail.wave*=1-tip;
    }

    // Specify the four actual touchdown times, in BL, BR, FL, FR order.
    // During stance z travels at exactly the pointer's speed. During return
    // a cubic adds one whole stride, matching velocity at plant and toe-off.
    function gait(distance,stance,touch,front,rear,body,cycles=1) {
        function sample(p,t) {
            const run=stance<.48;
            for (let i=0;i<4;i++) {
                const q=p[feet[i]], fore=i>=2, side=i%2 ? -1 : 1;
                const u=frac(t-touch[i]), swing=clamp((u-stance)/(1-stance));
                const arc=swell(swing);
                q.x=side*((fore ? 8.4 : 9.6)-1.2*arc);
                q.z=(fore ? (run ? 20 : 17) : -17)+distance*(stance*.5-u+ss(0,1,swing));
                q.y=(fore ? front : rear)*arc;
                q.curl=.85*arc*(1-.35*sin(swing-.5));
            }
            body(p,t);
        }
        sample.cycles=cycles;
        sample.stride=distance*cycles;
        return sample;
    }

    // Turning in place is a sequence of steps around planted toes. The
    // return stroke swings the foot to the next sector of the circle.
    function pivot(p,t,steps,height,start=.09,end=.89,biped=false,turns=1) {
        // Roll into a steady angular velocity. Spending the entire centre
        // of the turn at a sprint would leave just two frames per footfall.
        const time=clamp((t-start)/(end-start)), ramp=.19;
        const edge=min(time,1-time);
        const progress=(edge<ramp ? edge*edge/(2*ramp) : edge-.5*ramp)/(1-ramp);
        const u=(time<.5 ? progress : 1-progress)*turns, yaw=TAU*u*Math.sign(steps);
        const n=abs(steps), sector=TAU/steps;
        const weight=win(t,start-.05,end+.05,.1);
        p.root.yaw+=yaw;
        for (let i=0;i<(biped ? 2 : 4);i++) {
            const q=p[feet[i]], x=q.x, z=q.z;
            const f=frac(n*u-[0,.5,.52,.02][i]);
            const stance=turns>1 ? .38 : .48;
            const swing=clamp((f-stance)/(1-stance));
            const a=sector*(.5*stance-f+ss(0,1,swing))*weight;
            const c=Math.cos(a), s=Math.sin(a);
            q.x=x*c+z*s;
            q.z=z*c-x*s;
            q.y+=height*swell(swing)*weight;
            q.curl=max(q.curl,.7*swell(swing)*weight);
        }
        return n*u;
    }

    // A hop turns only while airborne. Leading and trailing half turns
    // can have independent heights, timing and landing accents.
    function hop(p,t,start,end,turns,height) {
        const u=ss(start,end,t);
        const air=Math.sin(Math.PI*u);
        p.root.yaw+=TAU*turns*u;
        lift(p,air*height);
        for (const id of feet) {
            const q=p[id];
            q.y+=air*(id[3]==='F' ? 6 : 4);
            q.curl=mix(q.curl,.86,air);
        }
        return air;
    }

    // Some animals roll shoulder to hip, not nose over tail. Keep the
    // spine long and the paws drawn in around the cylinder of the torso.
    function barrel(p,t,length,lag) {
        const rock=sin(t);
        p.root.roll=TAU*t-lag*rock;
        // Unfold when the belly is clear of the floor. A tucked foot can
        // otherwise be completely inside a round torso for the whole turn.
        const up=ss(-.42,.78,-Math.cos(p.root.roll));
        p.root.pitch=.07*rock;
        p.pelvis.y=22;
        p.pelvis.z=-length;
        p.chest.y=22;
        p.chest.z=length*.72;
        p.chest.roll=.13*rock;
        p.pelvis.roll=-.16*rock;
        p.head.y=25;
        p.head.z=length+12;
        p.head.pitch=.04+.19*up;
        p.head.roll=-.28*sin(t-.069);
        pair(p,1,10,3-6*up,length+3,.86-.52*up);
        p.legBL.z=p.legBR.z=-length+1-3*up;
        p.legBL.y=p.legBR.y=4-7*up;
        p.legBL.curl=p.legBR.curl=.81-.53*up;
        if (rig.coat!=='pug') {
            p.tail.lift=-.12;
            p.tail.curlUp=.36;
            p.tail.side=.17*sin(t-.14);
            p.tail.curlSide=.28*sin(t-.29);
        }
    }

    // Place the pet in bed in three beats. The centres describe the hips,
    // shoulders and chin, in that order, and may overlap or run in reverse.
    function settle(hips,shoulders,chin,act) {
        return {hips,shoulders,chin,act};
    }
    function travel(from,to,t,plan,rising) {
        const half=rising ? .23 : .24;
        const blend=at=>ss(max(rising ? 0 : .26,at-half),min(1,at+half),t);
        const hips=blend(plan.hips), chest=blend(plan.shoulders), head=blend(plan.chin);
        const p=CatPose.lerp(from,to,chest);
        function move(id,f) {
            for (const k in from[id]) p[id][k]=mix(from[id][k],to[id][k],f);
        }
        move('pelvis',hips);
        move('head',head);
        move('earL',blend(plan.chin+.03));
        move('earR',blend(plan.chin+.05));
        // Let the tail fold around the flank for the whole descent.
        // Delaying the tip avoids a sweep across both feet as the hips sit.
        if (rising) move('tail',blend(plan.hips+.095));
        else {
            move('tail',ss(.272,.884,t));
            const follow=ss(.336,.982,t);
            p.tail.curlSide=mix(from.tail.curlSide,to.tail.curlSide,follow);
            p.tail.curlUp=mix(from.tail.curlUp,to.tail.curlUp,follow);
        }
        move('eyes',blend(plan.chin-.035));
        for (let i=0;i<4;i++) {
            const at=(i<2 ? plan.hips : plan.shoulders)+(i%2 ? .028 : -.05);
            const f=blend(at), id=feet[i];
            move(id,f);
            p[id].y+=(rising ? 3.5 : i<2 ? .55 : 1.25)*swell(f);
        }
        p.fx.zzz=rising ? 1-ss(0,.1,t) : ss(.91,1,t);
        plan.act(p,t);
        return p;
    }

    // The pointer and impact marks must meet on frame .4. Change the arc,
    // wrist, anticipation, momentum and recoil without moving that target.
    function strike(x,y,z,act,peak=.22) {
        return (p,t,side,yaw)=>{
            const both=!side, contact=lib.clips.pawLeft.hit;
            // A short click only gets ten frames before contact at 60 Hz.
            // Open the elbow first and bring it inward later than the wrist,
            // so the paw stays beside the cheek on both sides of the pet.
            const apex=.2+(peak-.2)*.52;
            const drop=ss(apex,contact,t);
            const up=ss(0,apex,t)*(1-drop);
            const hit=drop*(1-ss(.55,.93,t));
            const back=bump(t,.74,.18);
            const hand=side || 1;
            const near=side ? .5-.5*side*Math.sin(yaw) : .5;
            const twist=(side*.071-.55*Math.sin(yaw))*ss(0,apex,t)*(1-ss(.131,contact,t));
            const spec=models[rig.coat];
            const reach=pawReach(spec);
            p.root.yaw+=twist;
            for (const id of feet) {
                const q=p[id], sign=id[4]==='L' ? 1 : -1;
                if (id[3]==='F' && (both || sign===side)) {
                    const width=(reach ? mix(x,15+.81*reach,.6) : x)+(both ? 2 : (near-.5)*6);
                    const height=spec?.leg ? mix(y,21+.99*reach,.52) : y;
                    const arc=reach ? 4*sin(clamp(t/contact))**2 : 0;
                    q.x=mix(q.x,sign*(both ? 7.5 : 5),hit)+sign*((width-sign*q.x)*up+arc);
                    q.y=q.y*(1-up-hit)+height*up+6*back;
                    q.z=mix(q.z,40,hit)+(z-q.z-13*(near-.5))*up+7*back;
                    q.curl=mix(q.curl,.2,up)*(1-hit)+.48*back;
                } else if (twist) {
                    const c=Math.cos(twist), s=Math.sin(twist), before=q.x;
                    q.x=before*c-q.z*s;
                    q.z=q.z*c+before*s;
                }
            }
            // Reach and slide are numeric chest channels in CatPose.rest.
            // The controller blends them together with the shoulders,
            // including when a moving animal taps or lets go of the yarn.
            p.chest.reach=hit;
            p.pelvis.y-=5*up+1.5*hit;
            p.chest.y+=(both ? 8 : 4)*up-8*hit;
            p.chest.z+=-6*up+4*hit;
            p.head.y+=(both ? 9 : 3)*up-13*hit;
            p.head.z+=-7*up+3*hit;
            lean(p,-side*5*up,-side*.15*up+side*.08*hit);
            p.head.pitch+=.23*hit;
            ears(p,.14*up+.29*hit,.07*hit);
            act(p,t,side,up,hit,back);
            if (t>=contact && t<1) {
                const progress=clamp((t-contact)/.36);
                const strength=Math.pow(1-progress,1.4);
                if (both || hand>0) p.fx.impactL=strength;
                if (both || hand<0) p.fx.impactR=strength;
                p.fx.phase=progress;
            }
        };
    }

    // Voice amplitude follows the live volume envelope. The clock keeps
    // advancing across repeated keys so an extended call doesn't restart.
    function call(p,force,pulse,rise,pitch,reach=0) {
        const lift=force*pulse;
        p.chest.y+=rise*.46*lift;
        p.chest.z+=reach*.4*lift;
        p.head.y+=rise*lift;
        p.head.z+=reach*lift;
        p.head.pitch+=pitch*lift;
        p.mouth.open=max(p.mouth.open,clamp(lift));
    }

    function pet(key,program) {
        programs[key]=program;
    }
    const tools={pet,gait,settle,strike,pivot,hop,barrel,whirl,call,look,lean,bow,paw,pair,ears,lift,wag,flag,
        sin,cos,swell,win,bump,ss,mix,clamp,frac,TAU};
    catMoves(tools);
    dogMoves(tools);
    smallMoves(tools);
    wildMoves(tools);

    function current() {
        // Two coats share the original cat skeleton. Some native models also
        // ask for its unmodified poses while solving their own anatomy.
        return lib.animal===rig.animal ? programs[rig.coat] : null;
    }

    // The gesture is centred between the last two swings of the pointer.
    // It often stops a few pixels to one side. Cover that small distance
    // in the turning steps, so we don't restart a walk after landing.
    // Keep the original centre for detecting a deliberate interruption.
    lib.landTurn=(turn,aim,x,z,dt)=>{
        if (turn.t<.4) return;
        const dx=x-turn.hx, dz=z-turn.hz;
        const near=1-ss(24,42,Math.hypot(dx,dz));
        const w=1-Math.exp(-dt*ss(.4,.62,turn.t)/.17);
        turn.offsetX=mix(turn.offsetX || 0,dx*near,w);
        turn.offsetZ=mix(turn.offsetZ || 0,dz*near,w);
        aim.x+=turn.offsetX;
        aim.z+=turn.offsetZ;
    };

    // Each desktop controller owns its own history. The gallery samples
    // arbitrary times and must never read or advance these springs.
    lib.tailDynamics=()=>{
        const program=current();
        if (!program) return;
        const coils=rig.coat==='pug' || rig.coat==='spitz';
        const dynamic=program.tail || coils || rig.coat==='axolotl';
        const length=rig.ANIMALS[rig.animal].dim.tailLen;
        const rate=dynamic ? (models[rig.coat]?.gait?.plume ? 29 : 34)*Math.sqrt(45/length) : 0;
        const keys=['lift','side','curlUp','curlSide'];
        const velocity=new Float64Array(4);
        const value=new Float64Array(4);
        let side=0, heading, handoff=0;
        return {
            // Choose a flank once. Land the turn on the same side as
            // the resting tail. Keep nose, paws and tail together through
            // a nap, even if the pointer jitters or the pet wakes.
            orient(p,yaw,state,still) {
                if (state==='idle' || state==='sit' || state==='loading' ||
                    state==='lieDown' || state==='sleep' || state==='wake' || state==='purr360') {
                    if (!side) side=yaw>0 ? -1 : 1;
                    if (side<0) reflect(p);
                    return;
                }
                if (state==='roll') {
                    // Wind around the same hip rather than crossing the
                    // entire width of the back on the first somersault.
                    if (!side) side=yaw>0 ? -1 : 1;
                    if (dynamic && !coils && side>0) {
                        p.tail.side=-p.tail.side;
                        p.tail.curlSide=-p.tail.curlSide;
                    }
                    return;
                }
                side=0;
                // The last strides of a run often include a fraction of a
                // walk cycle. Release into rest instead of hoisting the
                // tail into a walk and immediately dropping it again.
                if (dynamic && (state==='walk' || state==='run') && still>.044) {
                    const rest=anchors(program).idle.tail;
                    const w=ss(.044,.258,still), sign=yaw>0 ? -1 : 1;
                    const tail=p.tail;
                    tail.lift=mix(tail.lift,rest.lift,w);
                    tail.curlUp=mix(tail.curlUp,rest.curlUp,w);
                    tail.side=mix(tail.side,sign*rest.side,w);
                    tail.curlSide=mix(tail.curlSide,sign*rest.curlSide,w);
                    tail.wave=mix(tail.wave,rest.wave,w);
                }
            },
            follow(p,dt,state,reduced) {
                if (!dynamic) return;
                // A shake can start mid-swing. Ease out the running tail's
                // residual motion during anticipation, before the first
                // pivot. The scripted arc then owns the landing exactly.
                const tail=p.tail;
                if (reduced || state==='spinFall' || state==='roll' || state==='purr360') {
                    const joy=state==='purr360';
                    const duration=joy ? .39 : .15;
                    handoff+=dt;
                    if (reduced || handoff>=duration || heading===undefined) {
                        heading=undefined;
                        return;
                    }
                    // Sample from the actual take-off, never from the
                    // previous blended frame. This keeps the timing the
                    // same at 30 and 120 Hz and skips the neutral low tail.
                    const coast=handoff*Math.exp(-rate*handoff);
                    const lateral=ss(0,joy ? .28 : duration,handoff);
                    for (let i=0;i<4;i++) {
                        const key=keys[i];
                        const w=joy && i===0 ? ss(.09,.33,handoff) :
                            joy && i===2 ? ss(.13,.39,handoff) : lateral;
                        tail[key]=mix(value[i]+velocity[i]*coast,tail[key],w);
                    }
                    return;
                }
                handoff=0;
                if (heading===undefined) {
                    for (let i=0;i<4;i++) value[i]=tail[keys[i]];
                    velocity.fill(0);
                } else {
                    const turn=CatPose.wrap(p.root.yaw-heading);
                    value[1]+=turn*(coils ? .12 : .46);
                    // Exact critically damped response. A longer tip lags
                    // the base slightly even at low display refresh rates.
                    const decay=Math.exp(-rate*dt), tip=Math.exp(-rate*.78*dt);
                    for (let i=0;i<4;i++) {
                        const key=keys[i], w=i<2 ? rate : rate*.78, d=i<2 ? decay : tip;
                        const delta=value[i]-tail[key], b=velocity[i]+w*delta;
                        velocity[i]=(velocity[i]-w*b*dt)*d;
                        value[i]=tail[key]+=(delta+b*dt)*d;
                    }
                }
                heading=p.root.yaw;
            }
        };
    };

    function shape(p,name,t) {
        const spec=models[rig.coat];
        if (!spec) return;
        const run=name==='run', moving=run || name==='walk';
        if (spec.carriage && moving) {
            const [walkLift,walkCurl,runLift,runCurl,swing]=spec.carriage;
            const beat=run ? t : t*2;
            const tail=p.tail;
            tail.lift=(run ? runLift : walkLift)+(run ? .086 : .052)*cos(beat-.13);
            tail.curlUp=(run ? runCurl : walkCurl)+.14*cos(beat-.3);
            tail.side=swing*.42*sin(t-.1);
            tail.curlSide=swing*.83*sin(t-.24);
            tail.wave=swing*.42;
            tail.phase=TAU*t;
        }
        if (spec.motion) spec.motion(p,name,t,moving,run);
    }

    // Standing, aiming at a click and calling have different silhouettes.
    // Only set the elevation on a gesture. The breed's wrist, hip and ear
    // beats still drive lateral movement, including during a live overlay.
    function attention(tail,angles,w) {
        tail.lift=mix(tail.lift,angles[0],w);
        tail.curlUp=mix(tail.curlUp,angles[1],w);
    }

    function rest(program,name,t) {
        const sleeping=name==='sleep', busy=name==='loading';
        const p=base[busy ? 'sit' : name](0);
        // The old seated thumbnail was always turned toward a camera on
        // the left. Start square and let the actual bearing turn the neck.
        if (name==='sit' || busy) {
            p.head.yaw=0;
            p.head.roll=0;
        }
        const [depth,blink,slow]=program.breath;
        const cycle=sleeping ? t : t*2;
        const inhale=swell(cycle)*depth*(sleeping ? 1 : .72);
        p.chest.y+=inhale;
        p.head.y+=depth*swell(cycle-.06)*(sleeping ? .54 : .63);
        if (name!=='sit' && !busy) p.pelvis.y+=(sleeping ? .5 : .27)*inhale;
        if (sleeping) {
            p.root.squash+=.024*inhale;
            p.fx.phase=t;
        } else {
            const at=name==='idle' ? blink : busy ? .25+blink*.56 : (program.breath[3] ?? 1-blink);
            p.eyes.open*=1-bump(t,at,slow);
        }
        if (busy) {
            p.spinner.alpha=1;
            p.spinner.phase=frac(.75+4*t);
        }
        shape(p,name,t);
        if (program.tail) {
            if (name==='idle') {
                const [lift,up,side,bend]=program.tail.rest;
                Object.assign(p.tail,{lift,curlUp:up,side,curlSide:bend});
            } else if ((name==='sit' || busy) && program.tail.seat) {
                const [side,bend]=program.tail.seat;
                p.tail.side=side;
                p.tail.curlSide=bend;
            }
        }
        program[name](p,t);
        return p;
    }

    // Cache only the neutral keys. All sampled poses, including endpoints,
    // belong to the caller and may be changed by tracking and transitions.
    function anchors(program) {
        if (!program.keys) {
            program.keys={idle:rest(program,'idle',0),sit:rest(program,'sit',0),
                sleep:rest(program,'sleep',0)};
        }
        return program.keys;
    }

    function down(program,t) {
        const {idle,sit,sleep}=anchors(program);
        if (t>=.26) return travel(sit,sleep,t,program.lieDown,false);
        const p=CatPose.lerp(idle,sit,ss(0,.26,t));
        p.legBL.y+=3*bump(t,.1,.08);
        p.legBR.y+=3*bump(t,.18,.075);
        return p;
    }

    function stretch(program,t,height) {
        const p=baseStretch(0,height);
        p.chest.reach=1;
        shape(p,'stretch',t);
        program.stretch(p,t,clamp(height/34));
        return p;
    }

    function voice(program,p,envelope,loud,seconds) {
        const e=clamp(envelope);
        // The mouth opens in a few frames. Let the heavier tail catch up,
        // keeping its lift across repeated volume presses in the same call.
        if (program.tail) attention(p.tail,program.tail.call,min(e,ss(0,.21,seconds))*(.55+.45*loud));
        program.meow(p,seconds,e*(.64+.36*loud));
        p.fx.meow=max(p.fx.meow,e);
        p.fx.loud=loud;
        p.fx.boil=Math.floor(seconds*7)%3;
        return p;
    }

    // Wind up on the actual feet. The trailing tail is low before the
    // first turn so looking toward the camera cannot pump it up and down.
    function whirl(steps,height,turns=1,biped=false) {
        function turn(p,t,w) {
            const coil=bump(t,.061,.061);
            const n=pivot(p,t,steps,height,.052,.431,biped,turns);
            p.root.yaw-=Math.sign(steps)*.33*coil;
            bow(p,8*coil+3*w*swell(n*2),4*coil);
            lean(p,4*w*sin(n),-.14*w*sin(n));
            p.pelvis.y-=5*coil;
            if (rig.coat!=='pug') {
                const lower=win(t,0,.48,.063);
                p.tail.lift=mix(p.tail.lift,-.28,lower);
                p.tail.curlUp=mix(p.tail.curlUp,.39,lower);
                p.tail.side=mix(p.tail.side,-Math.sign(steps)*.49,lower);
                p.tail.curlSide=mix(p.tail.curlSide,-Math.sign(steps)*.81,lower);
            }
        }
        turn.turns=Math.sign(steps)*turns;
        return turn;
    }

    // Begin the landing in the chest and pelvis frame. Constrain the last
    // few units of each kick after its individual recoil has been added.
    function foldPaws(p,spec,w,limit) {
        const g=spec?.gait || {}, leg=spec?.leg || 21;
        for (let i=0;i<4;i++) {
            const front=i>=2, side=i%2 ? -1 : 1;
            const foot=p[feet[i]], base=front ? p.chest : p.pelvis;
            const x=base.x+side*(front ? 8.6 : 9.2), y=base.y-9.6;
            const z=base.z-(front ? 1 : 0);
            if (limit) {
                const span=Math.hypot(foot.x-x,foot.y-y,foot.z-z);
                const reach=leg*(front ? .99 : 1.045);
                if (span<=reach) continue;
                const amount=w*(1-reach/span);
                foot.x=mix(foot.x,x,amount);
                foot.y=mix(foot.y,y,amount);
                foot.z=mix(foot.z,z,amount);
            } else {
                const spread=front ? g.fold ?? .19 : g.kick ?? .43;
                const kick=side*sin(12*p.eyes.phase/(3*TAU)+(front ? .13 : 0));
                foot.x=mix(foot.x,x+side*leg*spread,w);
                foot.y=mix(foot.y,y-leg*(front ? .79 : .74)+kick,w);
                foot.z=mix(foot.z,z-(front ? 4 : 1)+kick*1.4,w);
                foot.curl=mix(foot.curl,front ? .22 : .1,w);
            }
        }
    }
    function reflect(p) {
        for (const joint of [p.root,p.pelvis,p.chest,p.head]) {
            joint.x=-joint.x;
            joint.roll=-joint.roll;
        }
        p.head.yaw=-p.head.yaw;
        p.root.yaw=-p.root.yaw;
        p.tail.side=-p.tail.side;
        p.tail.curlSide=-p.tail.curlSide;
        p.eyes.lookX=-p.eyes.lookX;
        [p.earL,p.earR]=[p.earR,p.earL];
        [p.legFL,p.legFR]=[p.legFR,p.legFL];
        [p.legBL,p.legBR]=[p.legBR,p.legBL];
        for (const id of feet) p[id].x=-p[id].x;
    }

    // Landing keys are signed roll in degrees, time of first ground contact,
    // time the pet pushes up and final bearing in degrees. Keep the camera
    // and spiral clock in real time while the joints take their own time.
    function fall(program,t,yaw) {
        const keys=anchors(program), spec=models[rig.coat];
        const [angle,ground,recover,bearing]=program.landing;
        const side=Math.sign(angle);
        const spin=win(t,.04,.49,.1), landed=win(t,ground-.012,recover+.067,.069);
        let p;
        if (t>.39) {
            const phase=t<.47 ? t :
                t<ground ? mix(.47,.57,(t-.47)/(ground-.47)) :
                t<.65 ? mix(.57,.65,(t-ground)/(.65-ground)) :
                t<recover ? mix(.65,.82,(t-.65)/(recover-.65)) :
                mix(.82,.885,clamp((t-recover)/(.921-recover)));
            p=base.spinFall(phase,yaw);
            shape(p,'spinFall',phase);
            p.root.yaw-=3*TAU;
            if (side<0) reflect(p);
            p.root.yaw+=TAU*(program.wind.turns || side)+side*(35-bearing)*CatPose.DEG*landed;
            p.root.roll+=(angle-side*150)*CatPose.DEG*landed;
            if (t>.873) p=CatPose.lerp(p,keys.idle,ss(.873,.998,t));
            p.eyes.phase=t<.962 ? 3*TAU*t : 0;
            p.eyes.dizzy=1-ss(.882,.933,t);
            p.fx.stars=win(t,ground-.05,.923,.075);
            p.fx.phase=frac(t*3);
        }
        if (t<.47) {
            const winding=clone(keys.idle);
            program.wind(winding,t,spin);
            winding.eyes.dizzy=ss(.12,.2,t);
            winding.eyes.phase=t*3*TAU;
            p=p ? CatPose.lerp(winding,p,ss(.39,.47,t)) : winding;
        }
        const pads=pawReach(spec)>0;
        const folded=pads ? ss(.28,1.55,abs(CatPose.wrap(p.root.roll))) : 0;
        if (folded) foldPaws(p,spec,folded,false);
        program.spinFall(p,t,spin,landed,bump(t,.92,.08));
        if (folded) foldPaws(p,spec,folded,true);
        if (folded && !spec) {
            p.head.z+=6*folded;
            p.head.x-=3*side*folded;
            // Fold floppy ears against the cheeks before gravity changes
            // side. The long tips can then slide along the floor.
            if (rig.coat==='dog') ears(p,-.6*folded,-.5*folded);
            if (rig.coat==='golden') ears(p,-.6*folded,-.6*folded);
            if (rig.coat==='dachshund') ears(p,-.3*folded,-.36*folded);
        }
        if (t>.433 && pads && rig.coat!=='pug') {
            // Pre-position the brush before the hips tip over. Transform
            // the floor direction back into the rolling animal's frame.
            const trail=win(t,.433,.996,.132);
            const c=Math.cos(p.root.roll), s=Math.sin(p.root.roll);
            const tail=p.tail;
            tail.side=mix(tail.side,Math.atan2(side*.69*c-.24*s,.68),trail);
            tail.lift=mix(tail.lift,Math.asin(-side*.69*s-.24*c),trail);
            tail.curlSide=mix(tail.curlSide,-side*(spec?.gait?.plume ? .88 : .52),trail);
            tail.curlUp*=1-trail*.67;
        }
        return p;
    }

    function sample(program,name,t,yaw) {
        switch (name) {
        case 'walk': case 'run': {
            const gait=program[name];
            const cycle=gait.cycles ? frac(t*gait.cycles) : t;
            const p=base[name](cycle,yaw);
            shape(p,name,cycle);
            gait(p,cycle);
            if (p.root.y>0 && rig.coat!=='frog') pushOff(p);
            return p;
        }
        case 'idle': case 'sit': case 'loading': case 'sleep':
            return rest(program,name,t);
        case 'lieDown': return down(program,t);
        case 'wake': {
            const {sleep,idle}=anchors(program);
            return travel(sleep,idle,t,program.wake,true);
        }
        case 'pawLeft': case 'pawRight': case 'pawBoth': {
            const p=clone(anchors(program).idle);
            const side=name==='pawLeft' ? 1 : name==='pawRight' ? -1 : 0;
            if (program.tail) attention(p.tail,program.tail.focus,win(t,0,1,.41));
            program.tap(p,t,side,yaw);
            return p;
        }
        case 'purr360': {
            const p=clone(anchors(program).idle);
            const joy=win(t,.04,.98,.12);
            p.eyes.happy=joy;
            p.fx.hearts=win(t,.12,.97,.11);
            p.fx.purr=joy;
            p.fx.phase=frac(t*2);
            program.purr360(p,t,joy);
            return p;
        }
        case 'spinFall': return fall(program,t,yaw);
        case 'stretch': return stretch(program,t,0);
        case 'meow':
            return voice(program,clone(anchors(program).idle),lib.meowAt(t),1,t*lib.clips.meow.duration);
        case 'roll': {
            const p=base.roll(t,yaw);
            // Wind around a flank, so the exit never interpolates a long
            // tail through straight down and flips its floor projection.
            // DIM still belongs to the previous pet before the first solve.
            if (rig.ANIMALS[rig.animal].dim.tailLen>20 && rig.coat!=='pug') {
                p.tail.lift=.1;
                p.tail.curlUp=0;
                p.tail.side=-1.31;
                p.tail.curlSide=-2.62;
            }
            shape(p,name,t);
            program.roll(p,t,swell(t));
            return p;
        }
        }
    }

    for (const name of lib.names) {
        const clip=lib.clips[name];
        clip.pose=(t,yaw=-Math.PI/4)=>{
            const program=current();
            return program ? sample(program,name,t,yaw) : base[name](t,yaw);
        };
        if (name==='walk' || name==='run') {
            const distance=clip.strideLength;
            Object.defineProperty(clip,'strideLength',{get(){
                const program=current();
                return program?.[name].stride || distance;
            }});
        }
    }
    // Dragging and volume changes are overlays on desktop. Feed them the
    // same curves as the gallery without replacing a running gait.
    const baseVoice=lib.scream;
    lib.stretchAt=(t,height)=>{
        const program=current();
        return program ? stretch(program,t,height) : baseStretch(t,height);
    };
    lib.scream=(p,e,loud,seconds)=>{
        const program=current();
        return program ? voice(program,p,e,loud,seconds) : baseVoice(p,e,loud,seconds);
    };
}
