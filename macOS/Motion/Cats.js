'use strict';

function catMoves({pet,gait,settle,strike,pivot,hop,barrel,call,look,lean,bow,paw,pair,ears,lift,
    sin,cos,swell,win,bump,ss,mix}) {
    // The shorthair follows an invisible speck. Its eyes lead, then the
    // pointed ear, then the chin. The last thing to move is the tail tip.
    pet('black',{
        breath:[.92,.32,.033],
        idle(p,t) {
            const track=win(t,.134,.55,.174);
            p.eyes.lookX+=.33*win(t,.078,.43,.09);
            p.earL.splay+=.14*bump(t,.165,.091);
            look(p,.13*track,-.051*track,.06*track);
        },
        walk:gait(40,.61,[0,.5,.25,.75],11,8,(p,t)=>{
            const pass=sin(t-.125);
            p.chest.x+=1.9*pass;
            p.head.roll-=.055*pass;
            p.earR.pitch+=.19*swell(t-.125);
        }),
        run:gait(93,.28,[.03,.115,.53,.43],15,11,(p,t)=>{
            const reach=swell(t+.13);
            bow(p,4*reach,4*reach);
            p.earL.splay+=.24*reach;
            p.earR.pitch+=.16*reach;
        }),
        sit(p,t) {
            // Only wash after settling. An ordinary pause ends at the glance.
            const glance=bump(t,.246,.14), clean=win(t,.37,.925,.21);
            const lick=bump(t,.655,.126);
            look(p,-.124*glance-.24*clean,.16*clean+.17*lick,-.066*glance);
            paw(p,-1,clean,13,34+3*lick,29,.86);
            p.eyes.open*=1-.97*lick;
            bow(p,3*lick,1.5*clean);
            lean(p,-3*clean,.115*clean);
        },
        loading(p,t) {
            const up=win(t,.035,.85,.15);
            look(p,.21*sin(2*t),-.31*up,.26*sin(t));
            p.eyes.lookX=.75*sin(4*t);
            p.eyes.lookY=.64*cos(4*t);
            paw(p,1,bump(t,.57,.17),20,34,27);
        },
        lieDown:settle(.49,.6,.77,(p,t)=>{
            const curl=bump(t,.61,.262);
            lean(p,2.7*curl,.06*curl);
            p.head.yaw+=.17*curl;
        }),
        sleep(p,t) {
            p.head.yaw+=.16;
            p.head.roll+=.16;
            p.earL.pitch+=.38*bump(t,.65,.065);
        },
        wakeSeconds:.84,
        wake:settle(.42,.56,.34,(p,t)=>{
            const arch=bump(t,.56,.28);
            p.earR.splay+=.55*bump(t,.16,.1);
            p.pelvis.y+=7*arch;
            bow(p,13*arch);
            pair(p,arch,8,0,35,.1);
            p.eyes.open*=1-.95*arch;
            look(p,.27*bump(t,.85,.12),-.24*arch);
        }),
        tap:strike(35,51,14,(p,t,s,up,hit,back)=>{
            // Catch, then draw the paw in to inspect it.
            const side=s || 1;
            look(p,side*(.21*up-.31*back),.18*back);
            paw(p,side,back,9,15,23,.94);
            if (!s) paw(p,-1,back,9,15,23,.94);
        }),
        landing:[153,.571,.798,34],
        spinFall(p,t,spin,flat,rise) {
            p.earR.pitch+=.49*spin;
            p.legFL.z+=6*flat;
            p.legFR.x+=7*flat;
            p.head.roll+=.12*flat;
            look(p,-.52*rise,-.14*rise,.23*rise);
        },
        purr360(p,t,joy) {
            const step=pivot(p,t,6,11);
            // A high question mark. The tiny tremor stays at the tip.
            bow(p,-joy*(3+2*cos(step*2)));
            look(p,.38*joy,-.1*joy,.12*joy*sin(step));
        },
        stretch(p,t,h) {
            const reach=swell(t);
            p.pelvis.y+=4*reach;
            bow(p,(3-2*h)*reach,4*reach);
            p.eyes.open*=1-swell(2*t);
        },
        meow(p,t,f) {
            call(p,f,.8+.2*sin(t*1.6),8,-.37,2);
            p.eyes.happy=f;
            p.earR.splay+=.41*f;
            look(p,.16*f,0,.22*f);
        },
        roll(p,t,over) {
            p.root.pitch-=.24*sin(t);
            p.head.roll+=.21*sin(t);
            p.legFL.y+=5*over;
        }
    });

    // Tabby. A hopeful nose, a heavy rump and a very soft landing.
    pet('orange',{
        breath:[1.57,.52,.064],
        idle(p,t) {
            const sniff=bump(t,.221,.156)+.54*bump(t,.411,.115);
            bow(p,2.15*sniff,1.6*sniff);
            look(p,-.058*sniff,.079*sniff);
        },
        walk:gait(35,.69,[.05,.55,.22,.72],7,6,(p,t)=>{
            const hip=sin(t-.125), weight=swell(t-.125);
            p.pelvis.x+=3.9*hip;
            p.pelvis.roll+=.16*hip;
            lean(p,-2.6*hip,-.09*hip);
            bow(p,5*weight,3*weight);
        }),
        run:gait(76,.34,[.01,.05,.5,.56],10,9,(p,t)=>{
            const air=swell(2*t+.72);
            p.root.squash=.963+.069*air;
            p.pelvis.y+=3.4*swell(t-.24);
            bow(p,2.4*(1-air),2);
            ears(p,.31*(1-air),.22*air);
        }),
        sit(p,t) {
            const ask=win(t,.376,.9,.214), lick=bump(t,.62,.113);
            p.legFL.x-=1.2;
            p.legFR.x+=1.2;
            pair(p,ask,6,16+2*lick,23,.89);
            bow(p,1.55*lick,2.3*lick);
            p.mouth.open=.27*lick;
            lean(p,1.6*bump(t,.26,.18),-.105*ask);
        },
        loading(p,t) {
            const slump=win(t,.2,.86,.26);
            bow(p,13*slump,7*slump);
            p.eyes.open*=1-.78*slump;
            p.mouth.open=.75*bump(t,.58,.14);
            p.legFL.z+=9*slump;
            p.legFR.z+=6*slump;
            ears(p,.37*slump,.2*slump);
        },
        lieDown:settle(.474,.571,.71,(p,t)=>{
            const sink=bump(t,.69,.217);
            p.root.squash-=.035*sink;
            lean(p,-3.2*bump(t,.59,.264),-.115*sink);
            p.legBL.x+=2.4*sink;
        }),
        sleep(p,t) {
            // Belly spread flat, one foreleg sticking out under the nose.
            Object.assign(p.head,{x:-3,yaw:-.22,roll:-.19,z:23});
            p.pelvis.x-=9;
            p.legFR.z=33;
            p.legFR.x=-13;
            p.legBL.z=-21;
            p.mouth.open=.33*bump(t,.68,.19);
        },
        wakeSeconds:.94,
        wake:settle(.71,.51,.37,(p,t)=>{
            const yawn=bump(t,.47,.23);
            p.mouth.open=yawn;
            p.eyes.open*=1-yawn;
            bow(p,-6*yawn,6*yawn);
            p.head.pitch-=.52*yawn;
            paw(p,-1,bump(t,.56,.31),14,0,36,.1);
            p.pelvis.y+=3*bump(t,.82,.13);
            lean(p,4*bump(t,.83,.14));
        }),
        tap:strike(20,36,28,(p,t,s,up,hit,back)=>{
            bow(p,5*up+6*hit,6*hit);
            p.pelvis.y-=4*up;
            p.root.squash-=.087*hit;
            p.eyes.open*=1-.94*bump(t,.49,.125);
            p.mouth.open=.46*back;
            if (!s) pair(p,up,29,37,31,.68);
        },.195),
        landing:[-157,.558,.818,26],
        spinFall(p,t,spin,flat,rise) {
            p.root.roll+=.1*flat;
            p.legBL.x-=9*flat;
            p.legBR.z+=9*flat;
            p.mouth.open=.59*flat;
            bow(p,8*rise,4*rise);
            p.eyes.open*=1-.98*rise;
        },
        purr360(p,t,joy) {
            const step=pivot(p,t,-4,7,.14,.83);
            const rock=sin(step)*joy;
            p.pelvis.x+=5*rock;
            lean(p,-5*rock,.2*rock);
            p.mouth.open=.42*joy;
            bow(p,7*bump(t,.87,.12),5*joy);
        },
        stretch(p,t,h) {
            const nuzzle=swell(2*t);
            bow(p,-6+3*nuzzle,6*nuzzle);
            p.pelvis.y-=7-3*h;
            lean(p,6*sin(t),-.24*sin(t));
        },
        meow(p,t,f) {
            const plea=swell(t*1.94);
            call(p,f,.47+.65*plea,4,-.18,7);
            p.eyes.happy=.82*f*plea;
            p.pelvis.y-=4*f;
            p.chest.x+=3*f*sin(t);
        },
        roll(p,t,over) {
            barrel(p,t,12,.47);
            p.root.squash-=.11*swell(2*t);
            lift(p,4*over);
            pair(p,over,13,-4,16,.32);
            p.legBL.x+=3*over;
            p.legBR.z-=8*over;
            p.eyes.open*=1-.94*over;
        }
    });

    // The fold kneads in alternating beats. The shoulders and folded
    // ears settle in the same order, even when falling asleep.
    function knead(p,left,right) {
        // Keep the supporting paw forward as the other one presses down.
        // Otherwise both wrists disappear inside the round chest.
        p.legFL.y+=12*left;
        p.legFR.y+=12*right;
        p.legFL.z+=13*left+7*right;
        p.legFR.z+=13*right+7*left;
        p.legFL.x+=3*left;
        p.legFR.x-=3*right;
        p.legFL.curl+=.56*left;
        p.legFR.curl+=.56*right;
        p.earL.pitch+=.44*left;
        p.earR.pitch+=.44*right;
        lean(p,4*(right-left),.21*(right-left));
        bow(p,4*(left+right),left+right);
    }
    pet('scottishFold',{
        breath:[1.18,.34,.051],
        idle(p,t) {
            const peer=bump(t,.275,.205);
            look(p,-.087*peer,.079*peer,-.135*peer);
            p.head.y-=1.35*peer;
            p.earR.pitch+=.12*bump(t,.415,.13);
        },
        walk:gait(33,.65,[.02,.52,.31,.81],8,6,(p,t)=>{
            const step=sin(t);
            lean(p,2.4*step,-.12*step);
            p.head.y+=1.8*swell(2*t-.2);
            p.earL.pitch+=.38*swell(t-.15);
            p.earR.pitch+=.38*swell(t+.35);
        }),
        run:gait(72,.35,[0,.125,.56,.45],9,10,(p,t)=>{
            p.head.y-=3*cos(t-.07);
            p.chest.roll+=.13*sin(t);
            p.pelvis.z+=2*sin(t);
            ears(p,.42*swell(t-.47),.12);
        }),
        sit(p,t) {
            // Press into the floor with the wrists, one paw at a time.
            knead(p,.23*bump(t,.255,.157),.27*bump(t,.43,.16));
            knead(p,.36*bump(t,.6,.169),.33*bump(t,.77,.165));
            p.eyes.open*=1-.65*bump(t,.699,.185);
        },
        loading(p,t) {
            const search=sin(t);
            look(p,-.28*search,-.12,.35*search);
            knead(p,bump(t,.42,.12),bump(t,.84,.12));
        },
        lieDown:settle(.42,.68,.8,(p,t)=>{
            const tuck=bump(t,.487,.187);
            p.legFR.z+=3.2*tuck;
            p.legFL.z+=3.1*bump(t,.583,.21);
            p.head.roll+=.08*bump(t,.71,.209);
        }),
        sleep(p,t) {
            p.head.yaw=.26;
            p.head.z=18;
            p.head.roll=-.26;
            p.pelvis.x=1;
            const dream=bump(t,.35,.12)-bump(t,.56,.12);
            pair(p,1,7,2,24,.84);
            p.legFL.z+=3*dream;
            p.legFR.z-=3*dream;
            p.earR.pitch+=.34*bump(t,.64,.09);
        },
        wakeSeconds:.88,
        wake:settle(.65,.53,.32,(p,t)=>{
            knead(p,bump(t,.49,.118),bump(t,.64,.12));
            const peek=win(t,.07,.39,.12);
            look(p,.19*peek,-.07*peek,.32*peek);
            p.eyes.open*=1-.91*bump(t,.72,.086);
        }),
        tap:strike(23,38,24,(p,t,s,up,hit,back)=>{
            p.head.roll+=.23*(s || 1)*(up-back);
            p.earL.pitch+=.61*(s<0 ? hit : up);
            p.earR.pitch+=.61*(s>0 ? hit : up);
            bow(p,4*hit);
            if (!s) {
                p.legFR.y-=9*up;
                p.legFL.y+=7*back;
                p.legFR.z+=3*back;
            }
            p.eyes.open*=1-.66*hit;
        }),
        landing:[141,.574,.794,41],
        spinFall(p,t,spin,flat,rise) {
            ears(p,.54*spin,.24*rise);
            const rock=flat*sin(6*t);
            p.head.roll+=.16*rock;
            p.legFL.z+=8*rock;
            p.legFR.z-=8*rock;
            lean(p,-4*rise,.25*rise);
        },
        purr360(p,t,joy) {
            const step=pivot(p,t,-5,8);
            const rock=sin(step)*joy;
            p.head.roll+=.23*rock;
            p.earL.pitch+=.5*joy*swell(step);
            p.earR.pitch+=.5*joy*swell(step+.5);
            bow(p,3.5*joy*swell(step*2));
        },
        stretch(p,t) {
            const press=sin(2*t);
            lean(p,4*press,.15*press);
            p.chest.roll+=.18*press;
            p.earL.pitch+=.38*swell(2*t);
            p.earR.pitch+=.38*swell(2*t+.5);
        },
        meow(p,t,f) {
            call(p,f,.72+.3*cos(1.3*t),4,-.15,2);
            p.eyes.happy=.94*f;
            ears(p,.62*f);
            lean(p,-5*f,.31*f);
        },
        roll(p,t,over) {
            ears(p,-.42*over,.18*over);
            p.head.y-=3*over;
            p.legFL.z+=5*sin(t);
            p.legFR.z-=5*sin(t);
            p.root.roll=.12*sin(t);
        }
    });

    // A beckoning paw and a pom-pom that pops up a beat after the hips.
    pet('japaneseBobtail',{
        breath:[.88,.3,.035,.4],
        idle(p,t) {
            const perk=bump(t,.21,.137);
            p.earL.splay+=.135*perk;
            bow(p,-1.06*perk,.62*perk);
            look(p,.086*perk,-.046*perk);
        },
        walk:gait(39,.56,[0,.5,.19,.69],14,9,(p,t)=>{
            const spring=swell(2*t);
            p.pelvis.y+=3*spring;
            p.chest.y+=2.3*spring;
            p.head.y+=3.6*swell(2*t-.12);
            p.head.roll+=.11*sin(t);
            p.earL.pitch+=.14*sin(2*t-.28);
        }),
        run:gait(82,.23,[0,.019,.54,.497],14,15,(p,t)=>{
            // Bound off the hind pair together. The head rises first,
            // then the rump and finally the little pom on the tail.
            const jump=bump(t,.371,.228), land=bump(t,.592,.149);
            lift(p,6*jump);
            p.head.y+=4*jump-2*land;
            p.head.roll+=.096*sin(t+.08);
            p.head.pitch-=.21*jump;
            p.pelvis.y+=6*swell(t+.04);
            ears(p,.21*jump,.29*land);
            for(const q of [p.legBL,p.legBR]) q.z-=4*jump*ss(0,2,q.y);
        }),
        sit(p,t) {
            const wave=win(t,.352,.89,.196), fold=bump(t,.648,.138);
            paw(p,-1,wave,19,31-4*fold,26+2*fold,.37+.59*fold);
            p.head.roll-=.12*wave;
            p.earL.pitch+=.14*bump(t,.192,.12);
        },
        loading(p,t) {
            const tick=win(t,.04,.86,.13);
            paw(p,-1,tick,22,25+9*cos(4*t),29,.46+.39*sin(4*t));
            p.earR.splay+=.29*tick*swell(4*t-.12);
            look(p,.32*sin(t),-.16*tick,-.26*tick);
        },
        lieDown:settle(.48,.61,.71,(p,t)=>{
            p.legFR.z+=3.2*bump(t,.46,.162);
            p.head.roll-=.106*bump(t,.565,.238);
        }),
        sleep(p,t) {
            Object.assign(p.head,{yaw:.43,roll:-.3,x:-4});
            p.pelvis.x=-4;
            p.legFR.z=23;
            p.earR.pitch+=.27*bump(t,.48,.093);
        },
        wakeSeconds:.68,
        wake:settle(.36,.45,.32,(p,t)=>{
            const pop=bump(t,.56,.156);
            bow(p,4*bump(t,.4,.1)-7*pop);
            lift(p,8*pop);
            paw(p,-1,bump(t,.73,.18),23,29,22,.8);
            p.earL.pitch+=.31*bump(t,.7,.11);
        }),
        tap:strike(26,45,21,(p,t,s,up,hit,back)=>{
            const fold=s || -1;
            const wrist=fold>0 ? p.legFL : p.legFR;
            wrist.curl+=.68*up;
            wrist.z+=4*up;
            paw(p,fold,back,20,19,22,.91);
            p.head.roll+=fold*.14*(hit-back);
            p.earR.splay+=.35*back;
        },.24),
        landing:[-148,.564,.764,39],
        spinFall(p,t,spin,flat,rise) {
            lift(p,3*rise);
            p.legFR.x+=9*flat;
            p.legFR.z+=11*flat;
            p.earL.pitch+=.47*rise;
            p.head.pitch-=.23*rise;
        },
        purr360(p,t,joy) {
            const leap=hop(p,t,.09,.42,.5,14)+hop(p,t,.47,.81,.5,20);
            p.head.roll-=.21*leap;
            paw(p,-1,bump(t,.84,.15),24,39,27,.67);
            ears(p,.42*leap);
        },
        stretch(p,t) {
            const arch=swell(2*t);
            p.pelvis.y+=4*arch;
            look(p,.28*sin(t),.15*arch);
            p.earR.pitch+=.36*swell(2*t-.2);
        },
        meow(p,t,f) {
            const chirp=swell(2.7*t);
            call(p,f,.28+.84*chirp,6,-.29);
            p.head.roll-=.19*f;
            p.earL.splay+=.31*f*chirp;
        },
        roll(p,t,over) {
            p.legFR.y+=9*over;
            p.root.pitch-=.36*sin(t);
            lift(p,6*swell(t-.18));
            p.head.yaw-=.24*sin(t);
        }
    });

    // A British shorthair moves its weight first. Its feet stay square,
    // with a long pause between a deliberate slow blink and a small nod.
    pet('britishShorthair',{
        breath:[1.23,.645,.059,.48],
        idle(p,t) {
            const weight=bump(t,.237,.195);
            p.eyes.open*=1-ss(0,.94,bump(t,.197,.087));
            bow(p,1.67*weight,1.22*weight);
            p.legFL.x+=2;
            p.legFR.x-=2;
            p.head.pitch+=.057*weight;
        },
        walk:gait(36,.71,[0,.5,.16,.66],6.5,6,(p,t)=>{
            const shift=sin(t-.05);
            p.pelvis.roll-=.14*shift;
            p.chest.roll+=.15*shift;
            p.chest.x+=2.7*shift;
            p.head.x+=2.2*sin(t-.16);
            p.head.y=mix(p.head.y,53,.62);
            for (const q of [p.legBL,p.legBR,p.legFL,p.legFR]) q.x*=1.32;
        }),
        run:gait(80,.38,[0,.49,.48,.01],9,7,(p,t)=>{
            // A sturdy diagonal trot. Keep the back level.
            const step=swell(2*t-.33);
            p.chest.y=28+4*step;
            p.pelvis.y=27+3*step;
            p.head.y=49+4*swell(2*t-.43);
            p.pelvis.z=-16;
            p.chest.z=14;
            p.chest.roll=.15*sin(t);
            p.head.roll=-.1*sin(t);
        }),
        sit(p,t) {
            const nod=bump(t,.54,.244);
            p.legFL.x=12;
            p.legFR.x=-12;
            bow(p,2.72*nod,1.65*nod);
            look(p,-.103*bump(t,.244,.164),.079*nod);
        },
        loading(p,t) {
            const glance=win(t,.04,.48,.1)-win(t,.54,.96,.1);
            p.eyes.lookX=.85*glance;
            p.head.yaw+=.13*glance;
            p.earL.splay+=.35*bump(t,.28,.086);
            p.earR.splay+=.35*bump(t,.73,.092);
        },
        lieDown:settle(.42,.6,.81,(p,t)=>{
            const tuck=bump(t,.627,.24);
            pair(p,tuck,6.5,2.5,15,1);
            p.head.pitch+=.105*bump(t,.744,.203);
        }),
        sleep(p,t) {
            // Symmetric loaf, with the chin held just off the floor.
            Object.assign(p.head,{x:0,yaw:.04,roll:0,z:19});
            p.head.y+=6;
            p.chest.y+=4;
            p.pelvis.x=p.chest.x=0;
            pair(p,1,6,2,12,1);
            p.earR.pitch+=.41*bump(t,.74,.085);
        },
        wakeSeconds:.86,
        wake:settle(.68,.45,.3,(p,t)=>{
            const pause=bump(t,.48,.26);
            p.chest.y+=5*pause;
            p.eyes.open*=1-.96*bump(t,.52,.134);
            look(p,-.29*pause,-.15*pause);
            paw(p,1,bump(t,.55,.12),14,6,21);
            paw(p,-1,bump(t,.72,.13),14,6,21);
        }),
        tap:strike(28,41,19,(p,t,s,up,hit,back)=>{
            p.chest.y+=4*up;
            p.pelvis.y-=3.5*up;
            p.chest.roll-=.14*s*hit;
            p.root.squash-=.095*hit;
            bow(p,6*hit-2*back);
            p.eyes.open*=1-.86*back;
        },.24),
        landing:[163,.57,.818,29],
        spinFall(p,t,spin,flat,rise) {
            p.pelvis.y-=4*spin;
            p.chest.roll+=.17*spin*sin(4*t);
            p.legBL.x-=8*flat;
            p.legBR.x+=8*flat;
            p.head.pitch-=.1*flat;
            p.head.y+=6*rise;
            p.eyes.open*=1-rise;
        },
        purr360(p,t,joy) {
            const at=pivot(p,t,4,8,.12,.88);
            const w=sin(at)*joy;
            p.pelvis.roll+=.17*w;
            p.chest.x+=4*w;
            bow(p,-4*joy+3*swell(at*2)*joy);
            look(p,.46*joy,-.18*joy);
            // Keep the thick base steady. The round tip follows the hips.
        },
        stretch(p,t,h) {
            p.pelvis.y-=5;
            p.chest.y+=5+2*swell(t);
            p.head.y+=4;
            p.head.pitch+=.27*swell(t)-.17*h;
        },
        meow(p,t,f) {
            call(p,f,.64+.31*swell(t),5,-.31,1);
            p.chest.y+=4*f;
            p.pelvis.y-=2*f;
            p.eyes.open*=1-.87*f;
            ears(p,.31*f,.18*f);
        },
        roll(p,t,over) {
            p.root.pitch+=.42*sin(t-.06);
            p.root.squash-=.075*over;
            p.head.z-=4*over;
            p.chest.y-=3*over;
            pair(p,over,5,9,8,1);
        }
    });

    // A low, quick walk gives way to the munchkin's upright peek. Keep
    // the elbows close and let the hips do the work of reaching up.
    function peek(p,w,t) {
        p.head.y+=8*w;
        p.chest.y+=5*w;
        p.head.z-=2*w;
        for (const side of [-1,1]) paw(p,side,w,7,18+side*2*sin(4*t),22,1);
    }
    pet('munchkin',{
        breath:[.83,.35,.035],
        idle(p,t) {
            const rise=win(t,.113,.568,.19);
            bow(p,-2.27*rise,-1.14*rise);
            look(p,.117*bump(t,.322,.18),-.082*rise,.04*rise);
        },
        walk:gait(22,.59,[.04,.54,.32,.82],6.2,5,(p,t)=>{
            p.head.y+=2.5*swell(2*t-.16);
            p.pelvis.y+=1.7*swell(2*t);
            lean(p,2.7*sin(t),.11*sin(t-.14));
        },2),
        run:gait(54,.31,[.02,.05,.48,.54],8,7,(p,t)=>{
            const leap=bump(t,.4,.22);
            lift(p,3.8*leap);
            p.chest.y-=3*swell(t+.3);
            p.head.pitch-=.19*leap;
            p.head.z+=3*leap;
            p.pelvis.z+=2*cos(t-.36);
            ears(p,.19*sin(t-.4));
        }),
        sit(p,t) {
            p.legFL.x-=1.5;
            p.legFR.x+=1.5;
            const tiptoe=bump(t,.235,.145);
            p.head.y+=1.45*tiptoe;
            p.head.pitch-=.063*tiptoe;
            peek(p,.79*bump(t,.602,.246),t);
            p.head.roll+=.113*bump(t,.725,.182);
        },
        loading(p,t) {
            const up=win(t,.035,.86,.15);
            peek(p,up,t);
            look(p,.37*sin(2*t),-.24*up,.17*sin(2*t-.16));
            p.legFL.y+=6*swell(3*t)*up;
        },
        lieDown:settle(.41,.52,.72,(p,t)=>{
            const tuck=bump(t,.469,.174);
            pair(p,tuck,7,3.6,20,.93);
            p.head.z+=2.15*tuck;
        }),
        sleep(p,t) {
            p.head.yaw=.41;
            p.head.z+=4;
            p.head.roll=.06;
            p.pelvis.z-=5;
            p.legBL.z=-18-5*bump(t,.46,.15);
            p.legBR.z=-19-4*bump(t,.67,.16);
            p.legFL.z=24;
        },
        wakeSeconds:.78,
        wake:settle(.68,.51,.24,(p,t)=>{
            const sit=bump(t,.45,.225);
            p.chest.y+=8*sit;
            p.head.z-=8*sit;
            peek(p,sit,t);
            p.earL.splay+=.39*bump(t,.28,.16);
            bow(p,4*bump(t,.8,.14));
        }),
        tap:strike(24,37,23,(p,t,s,up,hit,back)=>{
            // Short legs use a little rear and a forward chest slide.
            p.pelvis.y-=5*up;
            p.chest.y+=2*up;
            p.head.z-=5*up;
            p.chest.z+=6*hit;
            p.head.y-=4*hit;
            if (!s) pair(p,back,7,12,19,1);
        },.246),
        landing:[-144,.566,.788,33],
        spinFall(p,t,spin,flat,rise) {
            p.head.roll-=.11*flat;
            p.legFL.x-=7*flat;
            p.legFR.x+=7*flat;
            bow(p,-5*rise,-4*rise);
            p.earR.splay+=.42*rise;
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,8,6,.095,.795);
            lean(p,2.8*sin(n)*joy,.13*sin(n-.15)*joy);
            bow(p,-3*swell(n*2)*joy);
            peek(p,bump(t,.86,.132),t);
        },
        stretch(p,t,h) {
            const reach=swell(t);
            p.pelvis.y-=9;
            p.chest.z+=6;
            bow(p,-3*h,5*reach);
            look(p,.18*sin(t),-.23*reach);
        },
        meow(p,t,f) {
            call(p,f,.72+.33*sin(2*t),8,-.26,-4);
            p.eyes.happy=.67*f;
            p.pelvis.y-=3*f;
            p.chest.y+=2*f;
            p.head.roll+=.29*f;
        },
        roll(p,t,over) {
            p.pelvis.z-=3;
            p.head.z+=2;
            p.legBL.z-=5*over;
            p.legBR.z-=4*swell(t-.14);
            p.root.pitch+=.25*sin(2*t);
            p.earR.pitch+=.38*over;
        }
    });

    // The ragdoll melts over one shoulder. Its feet stop first, then
    // the loose neck and finally the long, heavy plume catch up.
    function melt(p,w) {
        lean(p,-7*w,.36*w);
        bow(p,7*w,2*w);
        p.legFR.z+=11*w;
        p.eyes.open*=1-.56*w;
    }
    pet('ragdoll',{
        breath:[1.07,.39,.061],
        idle(p,t) {
            const rub=bump(t,.295,.249);
            lean(p,2.45*rub,-.126*rub);
            look(p,-.087*rub,-.045*rub);
        },
        walk:gait(43,.66,[0,.5,.28,.78],8,7,(p,t)=>{
            p.chest.x+=3.1*sin(t);
            p.head.x+=4.1*sin(t-.11);
            p.head.roll+=.19*sin(t-.23);
            p.earR.splay+=.22*swell(t-.32);
        }),
        run:gait(85,.3,[0,.13,.61,.49],12,10,(p,t)=>{
            const reach=swell(t+.12);
            p.head.z+=5*reach;
            p.head.y-=3*sin(t-.31);
            p.earL.pitch+=.38*swell(t-.52);
            p.earR.pitch+=.36*swell(t-.6);
        }),
        sit(p,t) {
            const sink=bump(t,.316,.263);
            lean(p,-2.21*sink,.124*sink);
            p.legFR.z+=3.4*sink;
            p.eyes.open*=1-.36*sink;
            melt(p,.49*bump(t,.713,.218));
        },
        loading(p,t) {
            const left=win(t,.02,.5,.17), right=win(t,.52,.98,.17);
            melt(p,left);
            lean(p,7*right,-.31*right);
            p.legFL.z+=13*right;
        },
        lieDown:settle(.53,.51,.69,(p,t)=>{
            const flop=bump(t,.664,.293);
            melt(p,.53*flop);
            p.legBL.z-=4.36*flop;
        }),
        sleep(p,t) {
            p.head.roll=.58;
            p.head.yaw=.31;
            p.head.x=-6;
            p.chest.roll=.21;
            p.pelvis.x=8;
            p.legFR.x=-17;
            p.legFR.z=32;
            p.legFL.z=19;
            p.earL.pitch+=.28*bump(t,.76,.12);
        },
        wakeSeconds:.94,
        wake:settle(.62,.49,.56,(p,t)=>{
            const drape=bump(t,.52,.29);
            lean(p,-7*drape,.4*drape);
            p.legFR.z+=10*drape;
            p.eyes.open*=1-.78*bump(t,.68,.2);
            look(p,.32*bump(t,.8,.18),-.18*drape);
        }),
        tap:strike(32,42,22,(p,t,s,up,hit,back)=>{
            const flop=s || -1;
            lean(p,-5*flop*up,.24*flop*hit);
            bow(p,4*back,5*hit);
            p.eyes.open*=1-.65*back;
            if (!s) {
                p.legFR.y-=12*up;
                p.legFL.z+=6*up;
                p.legFR.z+=8*back;
            }
        },.2),
        landing:[-134,.592,.822,44],
        spinFall(p,t,spin,flat,rise) {
            p.earL.splay+=.5*spin;
            p.legFR.x+=13*flat;
            p.legFL.z+=11*flat;
            p.head.roll+=.18*flat;
            melt(p,.89*rise);
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,-5,9,.09,.81);
            lean(p,6*sin(n*.5)*joy,.27*joy*sin(n*.5-.21));
            melt(p,bump(t,.86,.13));
        },
        stretch(p,t,h) {
            const slide=sin(t);
            lean(p,8*slide,-.32*slide);
            p.pelvis.x-=4*slide;
            p.pelvis.y-=3;
            bow(p,3*swell(t)-2*h,5*swell(t));
        },
        meow(p,t,f) {
            call(p,f,.68+.26*sin(t),3,-.22,2);
            lean(p,-6*f,.34*f);
            p.eyes.happy=f;
            p.earL.pitch+=.19*f;
        },
        roll(p,t,over) {
            barrel(p,t,15,.2);
            p.head.x+=5*sin(t-.18);
            p.head.roll+=.31*over;
            p.legFR.z+=7*over;
        }
    });

    // The Bengal stalks with a level gaze. The hips coil behind the
    // shoulders before every launch and the spine lengthens in the air.
    function stalk(p,w) {
        bow(p,10*w,6*w);
        p.head.pitch-=.12*w;
        p.chest.y-=2*w;
        p.pelvis.y+=2*w;
        ears(p,-.17*w,.12*w);
    }
    pet('bengal',{
        breath:[.74,.64,.032],
        idle(p,t) {
            const aim=win(t,.146,.654,.201);
            stalk(p,.273*aim);
            p.eyes.lookX=.38*win(t,.065,.508,.11);
            p.earR.splay+=.147*bump(t,.224,.098);
        },
        walk:gait(48,.58,[0,.5,.34,.84],12,9,(p,t)=>{
            stalk(p,.69);
            // The gaze is low while the long forelegs carry the shoulder
            // blades up over the spine, one side at a time.
            p.chest.y=28.4+.76*cos(2*t-.13);
            p.chest.roll+=.19*sin(t);
            p.pelvis.roll-=.17*sin(t-.11);
            p.head.y+=1.2-1.1*cos(2*t-1.28);
            p.head.x-=cos(t-.62);
        }),
        run:gait(103,.235,[0,.086,.537,.416],15,14,(p,t)=>{
            // A flat, long suspension with the nose held on the target.
            // The hindquarters gather under the body after the catch.
            const reach=bump(t,.36,.286), coil=bump(t,.824,.17);
            lift(p,3.8*reach);
            p.chest.z+=4*reach;
            p.chest.y-=3+2*reach;
            p.chest.roll+=.15*sin(t+.17);
            p.pelvis.z+=5*(coil-reach);
            p.pelvis.y+=4*coil;
            p.head.y=41+2.5*reach-1.5*coil;
            p.head.z+=5+5*reach;
            p.head.pitch-=.13;
            p.head.roll*=.37;
            ears(p,.45*reach,.16);
        }),
        sit(p,t) {
            const spot=win(t,.142,.61,.193);
            look(p,-.154*spot,.091*spot);
            bow(p,2.09*spot,1.37*spot);
            paw(p,-1,bump(t,.516,.179),12,4.3,25,.34);
        },
        loading(p,t) {
            const stalk=win(t,.04,.95,.21);
            bow(p,12*stalk,11*stalk);
            look(p,.35*sin(2*t),-.28*stalk);
            p.eyes.lookX=.83*sin(2*t+.12);
            p.legFL.z+=7*stalk;
        },
        lieDown:settle(.616,.484,.733,(p,t)=>{
            pair(p,bump(t,.574,.245),10,1,29,.12);
            p.head.z+=3.42*bump(t,.51,.21);
            p.head.yaw-=.21*bump(t,.61,.239);
        }),
        sleep(p,t) {
            p.head.yaw=.08;
            p.head.y+=4;
            p.head.z=27;
            p.legFL.z=33;
            p.legFR.z=30;
            p.pelvis.z-=6;
            p.earL.splay+=.39*bump(t,.41,.064);
            p.legBL.z-=5*bump(t,.55,.16);
        },
        wakeSeconds:.64,
        wake:settle(.32,.38,.215,(p,t)=>{
            const aim=win(t,.26,.68,.15);
            stalk(p,aim);
            p.earL.splay+=.44*bump(t,.125,.074);
            p.pelvis.x+=3*aim*sin(6*t);
            const spring=bump(t,.735,.147);
            lift(p,7*spring);
            pair(p,spring,10,8,29,.32);
            bow(p,4*bump(t,.89,.081));
        }),
        tap:strike(34,38,19,(p,t,s,up,hit,back)=>{
            p.pelvis.y+=8*up;
            p.chest.y-=9*up;
            bow(p,7*up,8*hit);
            p.pelvis.z-=5*up;
            p.head.pitch-=.18*hit;
            p.eyes.lookY=-.54*up;
            ears(p,.36*hit);
        },.185),
        landing:[155,.567,.747,39],
        spinFall(p,t,spin,flat,rise) {
            p.head.z+=6*spin;
            p.earL.pitch+=.39*spin;
            p.legBL.z-=11*flat;
            p.legFR.z+=9*flat;
            stalk(p,.88*rise);
            p.pelvis.x+=4*rise;
        },
        purr360(p,t,joy) {
            stalk(p,bump(t,.115,.11));
            const air=hop(p,t,.2,.69,1,23);
            p.root.roll+=.18*air;
            p.legBL.z-=9*air;
            p.legBR.z-=9*air;
            // Extend for balance in the air and hook back up on landing.
            bow(p,8*bump(t,.735,.096),5*joy);
            look(p,.54*joy);
        },
        stretch(p,t) {
            const drive=swell(t);
            p.pelvis.z-=4*drive;
            p.pelvis.y+=3*drive;
            p.head.z+=6*drive;
            p.head.pitch-=.24;
            ears(p,-.27*drive);
        },
        meow(p,t,f) {
            const chirp=swell(4.2*t);
            call(p,f,.36+.74*chirp,2,-.16,6);
            p.chest.roll+=.14*f*sin(2*t);
            ears(p,-.19*f,.24*f*chirp);
        },
        roll(p,t,over) {
            p.root.pitch-=.54*sin(t);
            p.root.roll-=.18*sin(2*t);
            lift(p,7*over);
            p.legBL.z-=7*over;
            p.legBR.z-=7*over;
            ears(p,.23*over);
        }
    });

    // Sphynx ears triangulate a sound before the rest of the body turns.
    function listen(p,t,at,width,side,gain=1) {
        const near=side>0 ? p.earL : p.earR, far=side>0 ? p.earR : p.earL;
        const turn=gain*bump(t,at,width);
        near.splay+=gain*.48*bump(t,at-.047,width*.76);
        far.pitch-=.45*turn;
        look(p,.36*side*turn,-.09*turn,.12*side*turn);
        p.head.z+=4*turn;
    }
    pet('sphynx',{
        breath:[1.06,.43,.029],
        idle(p,t) {
            listen(p,t,.235,.16,1,.45);
            listen(p,t,.672,.202,-1,.32);
        },
        walk:gait(41,.57,[0,.5,.22,.72],15,7,(p,t)=>{
            p.chest.y+=2.2*swell(2*t);
            p.head.y+=3*swell(2*t-.1);
            p.earR.pitch-=.34*sin(t);
            p.earL.splay+=.31*sin(t-.1);
            p.head.yaw+=.13*sin(t-.16);
        }),
        run:gait(89,.26,[.08,0,.45,.53],12,15,(p,t)=>{
            p.head.y+=3;
            p.head.roll+=.12*sin(t-.07);
            ears(p,.48+.18*cos(t),-.16);
            p.earR.pitch-=.23*sin(t-.15);
        }),
        sit(p,t) {
            listen(p,t,.251,.157,-1,.397);
            const tuck=bump(t,.578,.244);
            pair(p,tuck,6,5.7,20,.86);
            bow(p,2.4*tuck,1.34*tuck);
        },
        loading(p,t) {
            // The outer ear stays put while the inner one swivels.
            const side=sin(t);
            p.earL.pitch+=.67*swell(2*t);
            p.earR.pitch+=.67*swell(2*t+.5);
            p.earL.splay+=.46*side;
            p.earR.splay-=.46*side;
            look(p,.34*sin(t-.09),-.18,.28*side);
        },
        lieDown:settle(.48,.64,.75,(p,t)=>{
            const fold=bump(t,.693,.241);
            ears(p,.22*fold,.087*fold);
            p.chest.x-=1.6*fold;
            p.head.z-=2.17*fold;
        }),
        sleep(p,t) {
            p.head.yaw=1.13;
            p.head.z=15;
            p.head.roll=.34;
            p.chest.z-=2;
            p.pelvis.z+=5;
            ears(p,.72,.08);
            p.earL.pitch-=.48*bump(t,.45,.106);
            p.earR.pitch-=.33*bump(t,.59,.088);
        },
        wakeSeconds:.72,
        wake:settle(.56,.44,.31,(p,t)=>{
            p.earL.pitch-=.84*bump(t,.13,.112);
            p.earR.pitch-=.77*bump(t,.21,.12);
            listen(p,t,.61,.21,1);
            p.head.y+=5*bump(t,.51,.22);
            p.eyes.open*=1-.69*bump(t,.78,.07);
        }),
        tap:strike(26,51,20,(p,t,s,up,hit,back)=>{
            const near=s<0 ? p.earR : p.earL, far=s<0 ? p.earL : p.earR;
            near.pitch-=.45*up;
            far.splay+=.64*up;
            ears(p,.39*hit);
            lean(p,-4*(s || 1)*back,.29*(s || 1)*back);
        }),
        landing:[-162,.561,.77,28],
        spinFall(p,t,spin,flat,rise) {
            ears(p,.6*spin,.41*flat);
            p.earL.pitch+=.4*flat*sin(7*t);
            p.earR.pitch-=.4*flat*sin(7*t);
            p.legFL.z+=6*flat;
            p.legFR.z+=6*flat;
            look(p,.38*rise,-.14*rise);
            p.earR.splay+=.5*rise;
        },
        purr360(p,t,joy) {
            const step=pivot(p,t,5,14,.17,.83);
            bow(p,-6*joy);
            p.earL.splay+=.4*joy*swell(step);
            p.earR.splay+=.4*joy*swell(step+.5);
            look(p,.36*joy,-.22*joy,.14*sin(step)*joy);
        },
        stretch(p,t,h) {
            p.chest.y+=2*swell(t);
            p.head.pitch-=.33*swell(t);
            ears(p,-.21+.48*swell(t),.33*swell(2*t));
            p.earR.pitch+=.41*sin(t);
        },
        meow(p,t,f) {
            call(p,f,.71+.33*cos(2*t),6,-.26,4);
            p.earL.splay+=.78*f;
            p.earR.pitch-=.32*f;
            p.head.roll+=.22*f*sin(t);
        },
        roll(p,t,over) {
            p.earL.pitch=1.27+.6*over;
            p.earR.pitch=1.27+.6*swell(t-.11);
            p.head.yaw+=.24*sin(t);
            p.root.pitch+=.33*sin(t+.1);
        }
    });

    // Persian. The big ruff settles into the paws and the tail follows
    // in a broad, slow fan. Even a surprised start ends in a little doze.
    function doze(p,w) {
        bow(p,10*w,3*w);
        p.eyes.open*=1-ss(.18,.75,w);
        p.head.roll+=.18*w;
        ears(p,.25*w);
    }
    pet('persian',{
        breath:[1.24,.81,.051,.4],
        idle(p,t) {
            const nod=bump(t,.287,.236);
            bow(p,2.74*nod,1.25*nod);
            p.eyes.open*=1-ss(.25,.94,nod);
            p.earL.splay+=.115*bump(t,.497,.106);
        },
        walk:gait(31,.72,[.035,.535,.29,.79],6,5,(p,t)=>{
            const wave=sin(t-.23);
            p.head.roll+=.105*wave;
            p.head.y+=1.7*cos(2*t-.5);
            p.chest.y+=2;
            p.head.x+=3*wave;
        }),
        run:gait(68,.385,[0,.145,.6,.46],8,9,(p,t)=>{
            p.root.squash=.95+.09*swell(2*t);
            p.head.y+=4*swell(t-.11);
            p.head.pitch-=.15;
            p.head.roll+=.11*sin(t);
            ears(p,.31*swell(t-.23),.16);
        }),
        sit(p,t) {
            const nod=bump(t,.39,.316);
            bow(p,4.1*nod,1.5*nod);
            p.head.roll+=.08*nod;
            // The natural blink at .4 already supplies the closed eyelids.
        },
        loading(p,t) {
            const sink=win(t,.045,.72,.246), notice=bump(t,.77,.102);
            doze(p,sink);
            bow(p,-7*notice);
            p.earL.splay+=.48*notice;
        },
        lieDown:settle(.46,.58,.83,(p,t)=>{
            p.eyes.open*=1-ss(.41,.689,t);
            p.head.roll+=.12*bump(t,.8,.19);
        }),
        sleep(p,t) {
            p.head.yaw=.72;
            p.head.roll=.34;
            p.head.z-=4;
            p.pelvis.z+=4;
            p.earL.pitch+=.41*bump(t,.47,.1);
        },
        wakeSeconds:.96,
        wake:settle(.69,.63,.46,(p,t)=>{
            const yawn=bump(t,.47,.18);
            look(p,-.21*yawn,-.44*yawn);
            p.mouth.open=.9*yawn;
            p.eyes.open*=1-yawn;
            p.legFL.z+=9*bump(t,.65,.25);
            doze(p,bump(t,.77,.142));
            p.earR.splay+=.46*bump(t,.91,.072);
        }),
        tap:strike(27,38,27,(p,t,s,up,hit,back)=>{
            p.head.y+=4*up;
            p.head.roll+=.21*(s || 1)*hit;
            p.eyes.open*=1-.93*hit;
            p.earR.pitch+=.42*back;
            bow(p,6*back);
        },.234),
        landing:[139,.589,.826,43],
        spinFall(p,t,spin,flat,rise) {
            p.head.z+=5*flat;
            p.head.roll-=.14*flat;
            p.legFL.x-=8*flat;
            p.legFR.x+=8*flat;
            doze(p,.73*rise);
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,-4,6,.09,.91);
            p.head.roll+=.23*joy*sin(n*.5);
            p.head.y+=5*joy;
            doze(p,.6*bump(t,.84,.154));
        },
        stretch(p,t,h) {
            const snuggle=swell(t);
            bow(p,4*snuggle-5*h,3*snuggle);
            ears(p,.36*snuggle,.16);
            p.pelvis.y-=6;
            p.eyes.open*=1-snuggle;
        },
        meow(p,t,f) {
            call(p,f,.67+.3*swell(t+.14),5,-.25,-2);
            p.eyes.happy=.93*f;
            p.head.roll+=.28*f;
            ears(p,.26*f);
        },
        roll(p,t,over) {
            p.head.x+=3*sin(t);
            p.head.roll+=.25*over;
            p.root.pitch+=.42*sin(t-.11);
            p.eyes.open*=1-.99*swell(t+.1);
        }
    });
}
