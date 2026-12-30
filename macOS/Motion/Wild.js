'use strict';

function wildMoves({pet,gait,settle,strike,pivot,hop,barrel,whirl,call,look,lean,bow,paw,pair,ears,lift,wag,flag,
    sin,cos,swell,win,bump,ss,mix,TAU}) {

    // Red fox. Triangulate a rustle with the ears before diving nose first.
    // The white tip trails at a distance, then comes round to warm the nose.
    pet('fox',{
        breath:[.84,.35,.033],
        tail:{rest:[-.576,.643,.355,.483],seat:[1.69,1.1],focus:[-.26,.58],call:[.017,.67]},
        idle(p,t) {
            const listen=bump(t,.269,.188);
            p.earL.pitch-=.202*bump(t,.153,.122);
            p.earR.splay+=.14*bump(t,.232,.136);
            look(p,-.15*listen,-.045*listen,-.16*listen);
            bow(p,-1.36*listen);
            p.tail.curlSide+=.226*bump(t,.458,.264);
        },
        walk:gait(42,.56,[0,.5,.41,.91],13,9,(p,t)=>{
            const tip=swell(2*t-.48);
            bow(p,6+2*tip,4);
            p.head.roll=.065*sin(t+.12);
            p.earL.pitch-=.19*tip;
            p.tail.lift=-.23+.1*cos(2*t);
            p.tail.curlUp=.39-.17*tip;
            wag(p,t,.23);
        }),
        run:gait(88,.265,[.09,.14,.57,.49],16,13,(p,t)=>{
            const vault=swell(t+.12);
            p.pelvis.y+=5*swell(t-.16);
            bow(p,5-7*vault,4*vault);
            ears(p,.23+.35*vault);
            p.tail.lift=-.07-.31*cos(t-.1);
            p.tail.curlUp=.18+.35*cos(t-.35);
            p.tail.side=.12*sin(t);
        }),
        sit(p,t) {
            const cock=bump(t,.291,.213);
            look(p,-.154*cock,-.076*cock,.162*cock);
            p.earR.pitch-=.184*bump(t,.197,.145);
            p.tail.curlSide+=.211*bump(t,.493,.294);
            p.tail.curlUp+=.144*bump(t,.679,.231);
        },
        loading(p,t) {
            const sound=sin(2*t);
            p.earL.splay+=.43*swell(4*t);
            p.earR.pitch-=.52*swell(4*t-.29);
            look(p,.31*sound,-.27,.28*sin(2*t-.13));
            lean(p,4*sound);
            p.tail.curlSide+=.76*sin(t);
        },
        lieDown:settle(.42,.64,.79,(p,t)=>{
            const circle=bump(t,.626,.301);
            lean(p,3.48*circle,.096*circle);
            p.head.yaw+=.198*circle;
            p.tail.side-=.158*bump(t,.481,.198);
            p.tail.curlUp+=.182*bump(t,.665,.228);
            p.legFL.z+=2.95*circle;
        }),
        sleep(p,t) {
            p.head.y+=3;
            p.head.z-=4;
            p.head.yaw+=.41;
            p.tail.curlSide-=.34+.12*sin(t);
            p.tail.curlUp+=.21+.13*bump(t,.51,.19);
            p.earR.pitch+=.44*bump(t,.72,.074);
        },
        wake:settle(.53,.42,.28,(p,t)=>{
            const hunt=bump(t,.69,.23);
            p.earL.pitch-=.57*bump(t,.14,.09);
            p.earR.pitch-=.49*bump(t,.25,.12);
            look(p,-.58*bump(t,.42,.24),.21*hunt,-.26*hunt);
            bow(p,18*hunt,7*hunt);
            p.pelvis.y+=6*hunt;
            p.tail.lift+=.41*hunt;
            paw(p,1,bump(t,.77,.15),7,13,23);
        }),
        tap:strike(23,44,27,(p,t,s,up,hit,back)=>{
            // A nose-dive. Hindquarters are the last to come down.
            p.pelvis.y+=12*hit;
            bow(p,8*hit-5*up,6*hit);
            ears(p,.39*up,-.19*hit);
            p.tail.lift+=.54*bump(t,.46,.32);
            p.tail.curlUp+=.57*back;
            look(p,(s||1)*.29*back,0,.23*back);
        },.19),
        landing:[-146,.582,.772,36],
        wind:whirl(-4,13),
        spinFall(p,t,spin,flat,rise) {
            ears(p,.45*spin,.48*flat);
            p.head.yaw+=.28*flat;
            p.legFL.z+=9*flat;
            p.legBR.z-=8*flat;
            p.tail.curlUp+=.49*flat;
            look(p,.38*rise,0,-.4*rise);
        },
        purr360(p,t,joy) {
            const air=hop(p,t,.15,.62,.75,22)+hop(p,t,.67,.91,.25,8);
            const land=bump(t,.605,.116);
            bow(p,15*land+6*bump(t,.13,.09),4*land);
            pair(p,air,8,15,24);
            look(p,.52*joy,.27*land,-.28*air);
            ears(p,.59*air);
            // Stream the brush behind the leap. The white tip floats
            // up as the forefeet absorb the landing.
            flag(p,t,.29-.16*air+.15*land,.59-.39*air+.24*land,.56+.12*air,.48+.31*sin(2*t-.2));
        },
        stretch(p,t,h) {
            const listen=bump(t,.33,.26);
            bow(p,4*swell(t),3+2*h);
            look(p,-.27*listen,-.19*h,.32*listen);
            p.earR.splay+=.42*listen;
            p.tail.lift-=.7+.29*sin(t);
            wag(p,t,.36);
        },
        meow(p,t,f) {
            const yip=.55+.45*swell(3*t);
            call(p,f,yip,9,-.38,6);
            ears(p,.5*f*yip);
            look(p,-.16*f,0,.33*f*sin(1.6*t));
            p.tail.curlUp+=.73*f*yip;
        },
        roll(p,t,over) {
            p.root.pitch+=.26*sin(t-.5);
            p.head.pitch+=.24*over;
            p.tail.side+=.68*over;
            p.tail.curlSide+=1.16*over;
            ears(p,.62*over);
        }
    });

    // Red panda. A mock threat: up on the heels, arms spread, then a
    // sheepish wobble. The striped tail counters the weight of the chest.
    function standTall(p,k) {
        p.pelvis.y+=5*k;
        p.chest.y+=12*k;
        p.head.y+=10*k;
        p.head.z-=7*k;
        p.legBL.x+=4*k;
        p.legBR.x-=4*k;
        p.tail.lift-=.42*k;
    }
    pet('panda',{
        breath:[1.28,.39,.047],
        tail:{rest:[-.512,.446,.39,.373],seat:[1.69,.18],focus:[-.14,.56],call:[.21,.44]},
        idle(p,t) {
            const curious=bump(t,.271,.188);
            bow(p,-1.83*curious);
            ears(p,-.102*curious,.131*curious);
            lean(p,-1.43*curious,-.108*curious);
            p.tail.side+=.105*sin(t);
            p.tail.curlSide+=.177*sin(t-.177);
        },
        walk:gait(33,.68,[.12,.62,.34,.84],9,7,(p,t)=>{
            const sway=sin(t+.04);
            lean(p,4*sway,.11*sway);
            p.pelvis.x-=3*sway;
            p.chest.y+=1.8*swell(2*t);
            p.tail.lift=-.14+.076*cos(2*t);
            p.tail.curlUp=.34;
            wag(p,t,-.39,.19);
        }),
        run:gait(61,.39,[.03,.13,.44,.57],10,11,(p,t)=>{
            const bounce=swell(t+.16);
            bow(p,-4*bounce,2*bounce);
            ears(p,.33*bounce,.16*bounce);
            p.pelvis.y+=5*swell(t-.14);
            p.tail.lift=.17+.32*cos(t-.17);
            p.tail.curlUp=-.11+.25*cos(t-.35);
            p.tail.curlSide+=.35*sin(t);
        }),
        sit(p,t) {
            // Rest a paw against the belly. Save the high guard for the spin.
            const curious=bump(t,.286,.186);
            p.earL.splay+=.157*curious;
            look(p,-.131*curious,-.062*curious);
            const hug=win(t,.354,.897,.244);
            pair(p,hug,9,15,18,.91);
            lean(p,1.75*hug,.086*hug);
            p.tail.curlSide+=.207*bump(t,.315,.226);
        },
        loading(p,t) {
            const sway=sin(2*t);
            standTall(p,.64);
            paw(p,1,.79,24,38+12*sway,21);
            paw(p,-1,.79,24,38-12*sway,21);
            lean(p,5*sway,.18*sway);
            look(p,-.33,-.24);
            p.tail.curlSide-=.48*sway;
        },
        lieDown:settle(.46,.54,.72,(p,t)=>{
            const curl=bump(t,.625,.288);
            pair(p,curl,10,5.42,18,.83);
            p.tail.curlUp+=.168*curl;
            lean(p,-2.61*curl,-.113*curl);
        }),
        sleep(p,t) {
            p.head.yaw-=.52;
            p.head.roll-=.39;
            p.head.x-=6;
            p.head.y+=19;
            p.head.z-=6;
            p.tail.side+=.06;
            p.tail.curlSide+=.29+.13*sin(t);
            pair(p,1,9,4+1.5*cos(t),16,.94);
            p.earL.pitch+=.28*bump(t,.31,.08);
        },
        wake:settle(.62,.53,.42,(p,t)=>{
            const balance=bump(t,.63,.3);
            standTall(p,balance);
            pair(p,balance,31,43,14,.32);
            lean(p,6*balance*sin(2*t),.31*balance*sin(2*t));
            p.tail.curlSide-=.72*balance;
            bow(p,6*bump(t,.88,.12));
        }),
        tap:strike(32,49,20,(p,t,s,up,hit,back)=>{
            standTall(p,up);
            if (s) paw(p,-s,.76*up,24,29,12);
            lean(p,4*(s||1)*back,.22*(s||1)*back);
            p.tail.side+=.34*hit;
            ears(p,.26*hit,.43*up);
            pair(p,.7*back,12,15,18,.87);
        }),
        landing:[152,.557,.809,32],
        wind:whirl(5,8),
        spinFall(p,t,spin,flat,rise) {
            p.head.roll+=.28*spin;
            p.legFL.x+=5*flat;
            p.legFR.x-=5*flat;
            p.legBL.z+=7*flat;
            p.legBR.z+=7*flat;
            p.tail.curlSide+=.85*flat;
            standTall(p,.39*rise);
            pair(p,rise,23,31,16);
        },
        purr360(p,t,joy) {
            const steps=pivot(p,t,-6,8,.14,.84,true);
            const rock=sin(steps)*joy;
            standTall(p,joy);
            pair(p,joy,31,49+6*rock,17,.25);
            lean(p,6*rock,-.22*rock);
            // A heavy brush makes two broad sweeps under six quick
            // shifts of weight. Lift the tip as the hands reach their apex.
            const sweep=steps/3, high=swell(steps/6);
            flag(p,t,.29+.18*high+.058*cos(sweep),.64+.21*high,
                -.51-.22*sin(sweep),-.64-.34*sin(sweep-.14));
        },
        stretch(p,t,h) {
            const rock=sin(t);
            lean(p,6*rock,-.26*rock);
            p.chest.y+=3*h;
            p.earL.pitch+=.44*swell(2*t);
            p.tail.lift-=.71;
            wag(p,t,-.53);
        },
        meow(p,t,f) {
            const huff=f*swell(2*t);
            standTall(p,.68*f);
            pair(p,f,28,37+10*huff,12,.2);
            look(p,.24*f,0,-.21*f);
            call(p,f,.71+.29*swell(2*t),4,-.26);
            p.tail.curlSide-=.5*huff;
        },
        roll(p,t,over) {
            barrel(p,t,12,.21);
            p.root.roll-=.38*over;
            p.head.roll+=.29*over;
            p.legFL.x+=10*over;
            p.legFR.x-=10*over;
            p.tail.curlSide+=.37*over;
        }
    });

    // Shore crab. Signal with one open pincer, answer with the other.
    // The eye stalks retract a beat before the claws close.
    function signal(p,side,k,open) {
        paw(p,side,k,19,33,14);
        const joint=side>0 ? p.earL : p.earR;
        joint.splay+=open*k;
        joint.pitch+=.61*k;
        p.head.roll-=side*.2*k;
    }
    function scuttle(p,t,quick) {
        const beat=quick ? t*2 : t;
        const pass=sin(beat);
        p.tail.phase=TAU*beat;
        p.tail.wave=quick ? 1 : .79;
        p.chest.y=26+(quick ? 3 : 1.8)*swell(2*beat);
        p.head.x=5*pass;
        p.head.roll=-.19*pass;
        p.head.yaw=.27*pass;
        paw(p,1,1,14,13+7*pass,12);
        paw(p,-1,1,14,13-7*pass,12);
        ears(p,quick ? -.31 : .21,.27*cos(beat-.16));
    }
    pet('crab',{
        breath:[1.78,.42,.035],
        idle(p,t) {
            signal(p,1,.259*bump(t,.262,.164),.44);
            signal(p,-1,.323*bump(t,.684,.168),-.46);
            p.earR.pitch+=.16*bump(t,.312,.131);
            p.head.yaw+=.107*sin(t);
        },
        walk(p,t) { scuttle(p,t,false); },
        run(p,t) { scuttle(p,t,true); },
        sit(p,t) {
            const up=bump(t,.31,.216);
            signal(p,1,.211*up,.45);
            signal(p,-1,.244*bump(t,.492,.214),-.39);
            p.head.yaw-=.142*up;
            p.earR.splay+=.14*bump(t,.733,.129);
        },
        loading(p,t) {
            const beat=sin(t*3);
            signal(p,1,.5+.49*beat,.55);
            signal(p,-1,.5-.49*beat,.55);
            p.eyes.lookY=.8*cos(4*t);
            p.eyes.lookX=.8*sin(4*t);
            p.chest.y+=4*swell(3*t);
        },
        lieDown:settle(.477,.627,.581,(p,t)=>{
            const tuck=bump(t,.62,.294);
            ears(p,-.26*tuck,-.32*tuck);
            pair(p,tuck,6,3.4,24);
            p.head.roll+=.077*bump(t,.483,.161);
            p.tail.phase=TAU*2*t;
            p.tail.wave=.187*bump(t,.529,.218);
        }),
        sleep(p,t) {
            pair(p,1,3,2,24);
            ears(p,-.58,-.72);
            p.earL.splay+=.81*bump(t,.63,.071);
            p.head.yaw=0;
            p.chest.y+=3*swell(t);
        },
        wake:settle(.42,.58,.36,(p,t)=>{
            p.earL.pitch+=.88*bump(t,.22,.16);
            p.earR.pitch+=.88*bump(t,.37,.17);
            signal(p,-1,bump(t,.54,.2),.69);
            signal(p,1,bump(t,.71,.19),.69);
            p.tail.phase=-TAU*3*t;
            p.tail.wave=.78*bump(t,.7,.25);
        }),
        tap:strike(27,33,16,(p,t,s,up,hit,back)=>{
            for (const side of [-1,1]) {
                const joint=side>0 ? p.earL : p.earR;
                if (!s || side===s) {
                    joint.splay+=.67*up-.94*hit+.42*back;
                    joint.pitch-=.74*hit;
                } else paw(p,-s,up,8,2,25);
            }
            p.head.roll+=.4*s*(hit-up);
            p.chest.y-=7*hit;
        },.18),
        landing:[160,.571,.797,29],
        wind(p,t,w) {
            p.root.yaw=TAU*ss(.051,.448,t);
            p.tail.phase=TAU*5*t;
            p.tail.wave=w;
            signal(p,-1,w,.71);
            p.chest.y-=6*w;
        },
        spinFall(p,t,spin,flat,rise) {
            ears(p,-.52*flat,.86*flat*sin(5*t));
            pair(p,flat,16,12,21);
            p.legFL.y+=11*flat*cos(4*t);
            p.legFR.y-=11*flat*cos(4*t);
            p.tail.wave=Math.max(p.tail.wave,flat*.61);
            signal(p,1,rise,.68);
        },
        purr360(p,t,joy) {
            p.root.yaw-=TAU*ss(.13,.81,t);
            p.tail.phase=-TAU*6*t;
            p.tail.wave=joy;
            lift(p,joy*6*swell(4*t));
            signal(p,-1,joy,.81*sin(t*6));
            signal(p,1,joy,-.81*sin(t*6));
            p.head.roll+=.38*joy*sin(4*t);
        },
        stretch(p,t,h) {
            p.chest.y+=5*h;
            p.head.yaw+=.5*sin(t);
            p.earL.splay+=.68*sin(t*3);
            p.earR.splay-=.68*sin(t*3);
            ears(p,.58*swell(t));
        },
        meow(p,t,f) {
            const click=sin(3*t);
            signal(p,1,f,click);
            signal(p,-1,f,-click);
            p.eyes.happy=f;
            call(p,f,.72+.28*click,6,0);
            lift(p,5*f*swell(t*2));
        },
        roll(p,t,over) {
            p.root.pitch-=.49*sin(t);
            pair(p,over,4,14,26);
            ears(p,-.45*over,-.72*over);
            lift(p,9*over);
        }
    });

    // Penguin. Balance over one webbed foot, take a short flat step and
    // swing the opposite flipper. At speed, skim along on the white belly.
    pet('penguin',{
        breath:[1.25,.46,.05],
        idle(p,t) {
            // Both feet stay down while the weight rocks over the instep.
            const shift=bump(t,.267,.211);
            lean(p,-1.97*shift,-.067*shift);
            p.legFR.x-=3.71*shift;
            p.legFL.z+=1.71*shift;
            const nod=bump(t,.595,.201);
            look(p,.093*shift,.098*nod);
            bow(p,1.97*nod,1.91*nod);
        },
        walk(p,t) {
            const weight=-cos(t+.057);
            p.head.x=6.3*weight;
            p.chest.x=4.2*weight;
            p.pelvis.x=3.5*weight;
            p.head.roll=-.2*weight;
            p.head.yaw=-.13*weight;
            p.head.y+=2*swell(2*t-.44);
            p.legFL.z=3-10*sin(t);
            p.legFR.z=3+10*sin(t);
            p.legFL.x+=4*weight;
            p.legFR.x+=4*weight;
        },
        run(p,t) {
            const kick=cos(t);
            p.chest.slide=1;
            p.head.y=30+2*swell(2*t);
            p.head.z=45;
            p.head.x=2.4*sin(t);
            p.head.roll=-.1*kick;
            p.head.pitch=-.18+.06*cos(2*t);
            p.chest.y=13+2*swell(2*t-.1);
            p.pelvis.y=12;
            p.legBL.z=-22;
            p.legBR.z=-22;
            p.legBL.y=7+6*kick;
            p.legBR.y=7-6*kick;
            paw(p,1,1,32,9+6*kick,12*sin(t));
            paw(p,-1,1,32,9-6*kick,-12*sin(t));
        },
        sit(p,t) {
            const shy=bump(t,.218,.156);
            p.head.yaw-=.127*shy;
            p.head.pitch+=.097*shy;
            const greet=win(t,.344,.892,.201);
            p.head.roll-=.11*greet;
            p.chest.x-=1.41*greet;
            p.legFL.x+=(12+1.47*sin(3*t))*greet;
            p.legFL.y+=(23-2.41*sin(3*t))*greet;
            p.legFL.z-=4*greet;
        },
        loading(p,t) {
            const rock=sin(t*2);
            lean(p,6*rock,-.19*rock);
            look(p,-.27,-.31);
            paw(p,1,1,28+9*rock,27+16*rock,10);
            paw(p,-1,1,28-9*rock,27-16*rock,10);
            p.legBL.y+=4*swell(t*2);
            p.legBR.y+=4*swell(t*2-.5);
        },
        lieDown:settle(.594,.695,.618,(p,t)=>{
            const w=bump(t,.566,.287);
            pair(p,w,25,13,2);
            bow(p,2.4*w,2.9*w);
            p.legBL.z+=2.73*w;
            p.legBR.z+=2.73*w;
            look(p,-.12*w);
        }),
        sleep(p,t) {
            p.head.x-=4;
            p.head.y+=3;
            p.head.z-=10;
            p.head.yaw=-.16;
            p.head.pitch+=.26;
            p.head.roll=-.21;
            pair(p,1,14,7+1.5*swell(t),16);
            p.legFL.x+=3*bump(t,.62,.1);
        },
        wake:settle(.39,.61,.49,(p,t)=>{
            const flap=win(t,.44,.9,.17);
            pair(p,flap,33,26+13*sin(6*t),1);
            p.head.pitch-=.33*bump(t,.63,.22);
            p.legBR.y+=8*bump(t,.75,.14);
            lean(p,6*flap,-.25*flap);
        }),
        tap:strike(35,43,19,(p,t,s,up,hit,back)=>{
            if (s) paw(p,-s,up,33,20,-7);
            bow(p,4*hit,9*hit);
            p.head.roll+=.22*s*back;
            p.legBL.y+=7*hit;
            p.legBR.y+=7*hit;
            pair(p,back,32,16,4);
        },.2),
        landing:[-147,.585,.804,37],
        wind(p,t,w) {
            const turn=pivot(p,t,-5,6,.064,.436,true);
            pair(p,w,35,29+8*sin(turn),1);
            lean(p,5*w*cos(turn),.23*w*sin(turn));
        },
        spinFall(p,t,spin,flat,rise) {
            p.head.roll-=.17*flat;
            p.head.pitch-=.19*flat;
            p.pelvis.z+=5*flat;
            p.head.x-=4*flat;
            pair(p,rise,33,24,6);
        },
        purr360(p,t,joy) {
            const steps=pivot(p,t,7,7,.13,.84,true);
            p.legBL.z+=3*joy;
            p.legBR.z+=3*joy;
            const dance=joy*sin(steps);
            flag(p,t,.59+.12*cos(steps),0,-sin(steps-.12),0);
            paw(p,1,joy,36,29+17*dance,2);
            paw(p,-1,joy,36,29-17*dance,2);
            lean(p,6*dance,-.2*dance);
            bow(p,-4*joy*swell(steps*2));
        },
        stretch(p,t,h) {
            lean(p,4*sin(t),-.19*sin(t));
            look(p,0,-.3*h);
            p.legBL.y+=7*swell(2*t);
            p.legBR.y+=7*swell(2*t-.5);
            p.legBL.z+=7;
            p.legBR.z+=7;
        },
        meow(p,t,f) {
            const wave=swell(3*t);
            call(p,f,.66+.34*wave,7,-.39);
            pair(p,f,35,20+20*wave,1);
            lean(p,-4*f,.22*f);
            p.eyes.happy=f;
        },
        roll(p,t,over) {
            p.root.pitch+=.37*sin(t);
            p.head.pitch+=.34*over;
            p.chest.y-=5*over;
            lift(p,5*over);
        }
    });

    // Opossum. A series of tiny nose pulses ends in a long, absolutely
    // still pause. The bare tail curls from the tip like a little hook.
    function nose(p,t,amount) {
        p.head.pitch+=.115*amount*cos(t);
        p.head.z+=1.82*amount*sin(t);
        p.head.y-=1.33*amount*cos(t);
    }
    pet('possum',{
        breath:[.78,.41,.032],
        tail:{rest:[-.69,1.08,.64,.534],seat:[1.73,-.5],focus:[-.23,1.04],call:[.1,1.4]},
        idle(p,t) {
            const sniff=win(t,.091,.405,.117);
            nose(p,t*5,.53*sniff);
            bow(p,1.37*sniff,1.28*sniff);
            p.earL.splay+=.154*bump(t,.399,.114);
            p.tail.curlUp+=.247*swell(t);
            p.tail.curlSide+=.163*sin(t);
        },
        walk:gait(31,.674,[.02,.52,.21,.71],7,6,(p,t)=>{
            bow(p,8,5);
            nose(p,t*2,.82);
            p.pelvis.x+=3*sin(t);
            p.tail.curlUp+=.53+.24*sin(t-.2);
            p.tail.curlSide+=.44*sin(t-.32);
        }),
        run:gait(55,.414,[0,.51,.55,.05],9,9,(p,t)=>{
            const hurry=cos(2*t);
            p.head.y=44+2*hurry;
            p.head.z=31;
            ears(p,.43,.31);
            p.chest.y=27-2*hurry;
            p.pelvis.y=28+2*hurry;
            p.tail.curlUp+=.36+.31*sin(2*t);
            p.tail.wave=.41;
        }),
        sit(p,t) {
            const sniff=bump(t,.248,.168);
            nose(p,4*t,.469*sniff);
            bow(p,1.71*sniff,2.25*sniff);
            look(p,-.174*sniff,0,.092*sniff);
            p.tail.curlSide+=.21*sin(t);
            p.tail.curlUp+=.72+.159*swell(t);
        },
        loading(p,t) {
            nose(p,6*t,1);
            p.eyes.lookX=.81*sin(t*3);
            p.tail.curlSide+=1.17*sin(t*2);
            p.tail.curlUp+=1.6;
            look(p,.24*cos(t),-.19);
            p.earR.splay+=.56*swell(3*t);
        },
        lieDown:settle(.55,.71,.65,(p,t)=>{
            const snuggle=bump(t,.666,.292);
            p.head.x-=2.76*snuggle;
            p.head.roll-=.184*snuggle;
            p.tail.curlSide+=.279*bump(t,.573,.236);
            nose(p,3*t,.381*bump(t,.46,.158));
        }),
        sleep(p,t) {
            p.head.roll+=.46;
            p.head.yaw-=.68;
            p.legFR.z+=8;
            p.legFL.z-=5;
            p.tail.curlSide+=.43+.52*sin(t);
            p.tail.curlUp+=.37;
            nose(p,9*t,bump(t,.69,.12));
        },
        wake:settle(.63,.48,.31,(p,t)=>{
            const peek=win(t,.15,.61,.136);
            nose(p,8*t,peek);
            lean(p,-6*peek,-.31*peek);
            p.tail.curlUp+=1.13*bump(t,.55,.24);
            paw(p,-1,bump(t,.76,.19),8,10,25);
            p.eyes.open*=1-bump(t,.59,.081);
        }),
        tap:strike(24,37,23,(p,t,s,up,hit,back)=>{
            look(p,-.23*(s||1)*up,.21*hit,-.23*back);
            bow(p,5*hit,6*hit);
            ears(p,.42*up,.55*back);
            nose(p,t*2,back);
            p.tail.curlUp+=1.1*up-.46*hit;
            p.tail.side-=.34*(s||1)*hit;
        },.19),
        landing:[168,.562,.828,27],
        wind:whirl(6,6),
        spinFall(p,t,spin,flat,rise) {
            // Play dead, then twitch the nose before opening the ears.
            const still=win(t,.583,.844,.066);
            ears(p,.17*spin,.56*still);
            for (const side of [-1,1]) {
                const arm=side>0 ? p.legFL : p.legFR;
                arm.x=mix(arm.x,p.chest.x+side*8,still);
                arm.y=mix(arm.y,p.chest.y-18,still);
                arm.z=mix(arm.z,p.chest.z-5,still);
            }
            p.tail.curlUp+=.74*flat;
            nose(p,9*t,rise);
            p.earL.pitch-=.49*rise;
        },
        purr360(p,t,joy) {
            const steps=pivot(p,t,-6,7,.16,.82);
            nose(p,5*t,joy);
            bow(p,6*joy,4*joy);
            flag(p,t,-.12+.09*cos(steps*.5),1.71+.33*sin(steps*.5-.1),-.47,-.91+.36*sin(steps*.5-.21));
            lean(p,2.7*sin(steps)*joy,.17*joy);
        },
        stretch(p,t,h) {
            const sniff=bump(t,.28,.22);
            nose(p,t*6,sniff);
            p.head.pitch-=.14*h;
            ears(p,.34*swell(t));
            p.tail.lift-=.88;
            p.tail.curlUp+=.83*swell(2*t);
        },
        meow(p,t,f) {
            const squeak=swell(t*3);
            call(p,f,.54+.46*squeak,4,-.21,7);
            nose(p,t*5,f);
            ears(p,.33*f*squeak,.53*f);
            p.tail.curlSide-=.92*f;
            p.eyes.open*=1-.8*squeak*f;
        },
        roll(p,t,over) {
            p.head.roll+=.38*over;
            p.legBR.z-=8*over;
            p.tail.curlSide+=1.23*over;
            p.tail.curlUp+=.41*sin(t);
            p.eyes.open*=1-over;
        }
    });

    // Otter. Wash both cheeks in opposite directions, then clasp the paws
    // over the pale bib. On the ground the spine bounds in a travelling wave.
    function wash(p,t,strength) {
        const rub=sin(6*t);
        paw(p,1,strength,12+2*rub,34+4*rub,26,.88);
        paw(p,-1,strength,12-2*rub,34-4*rub,26,.88);
        p.eyes.happy=mix(p.eyes.happy,1,strength);
        p.head.roll-=.15*strength*rub;
        p.head.yaw*=1-strength;
    }
    pet('otter',{
        breath:[.93,.34,.037],
        tail:{rest:[-.31,.18,.35,.12],seat:[1.21,-.71],focus:[-.25,.18],call:[-.18,.24]},
        idle(p,t) {
            const peek=bump(t,.264,.195);
            p.pelvis.y-=1.24*peek;
            bow(p,-2.74*peek,-1.71*peek);
            look(p,.112*peek,-.079*peek,-.087*peek);
            wag(p,t,.093,.212);
        },
        walk:gait(34,.6,[0,.5,.19,.69],8,8,(p,t)=>{
            lean(p,3.5*sin(t),.104*sin(t-.13));
            p.pelvis.x-=4*sin(t-.1);
            p.chest.y+=1.45*cos(2*t);
            p.head.z+=3;
            wag(p,t,-.26,.22);
        }),
        run:gait(71,.322,[.02,.076,.46,.512],9,12,(p,t)=>{
            const dive=swell(t-.18);
            bow(p,9*dive,6*dive);
            p.head.pitch-=.18*dive;
            p.chest.y-=5*dive;
            p.pelvis.y+=7*swell(t-.04);
            p.pelvis.z+=7*swell(t-.42);
            wag(p,t,.18);
        }),
        sit(p,t) {
            pair(p,1,5.8,16+.93*sin(t),21,.97);
            const inspect=bump(t,.268,.184);
            look(p,-.153*inspect,.131*inspect);
            bow(p,1.43*inspect,.93*inspect);
            wash(p,t*.53,.919*win(t,.376,.914,.209));
            p.tail.curlSide+=.15*sin(t);
        },
        loading(p,t) {
            // Turn an imaginary pebble between the palms.
            const turn=sin(4*t);
            paw(p,1,1,7+3*turn,19+6*cos(4*t),22,.88);
            paw(p,-1,1,7-3*turn,19-6*cos(4*t),22,.88);
            look(p,-.42,.19,.17*sin(t*2));
            p.eyes.lookY=-.56;
            p.tail.curlSide+=.3*sin(2*t);
        },
        lieDown:settle(.48,.66,.8,(p,t)=>{
            const tuck=bump(t,.607,.271);
            pair(p,tuck,6,9.31,22,.91);
            lean(p,-1.78*tuck,-.118*bump(t,.772,.216));
        }),
        sleep(p,t) {
            p.head.yaw-=.72;
            p.head.roll-=.45;
            p.head.y+=3;
            pair(p,1,6,4,24,.92);
            p.tail.curlSide-=.42+.22*sin(t);
            p.legFL.y+=2*bump(t,.61,.11);
        },
        wake:settle(.44,.32,.489,(p,t)=>{
            const rub=win(t,.39,.75,.146);
            wash(p,t,rub);
            p.chest.y+=8*rub;
            p.pelvis.y-=5*rub;
            p.head.z-=4*rub;
            p.head.y+=6*rub;
            bow(p,9*bump(t,.823,.151),3*rub);
            p.tail.curlSide+=.76*bump(t,.56,.28);
        }),
        tap:strike(22,39,26,(p,t,s,up,hit,back)=>{
            if (s) paw(p,-s,up,6,16,21);
            bow(p,5*hit,7*hit);
            pair(p,back,6,19,22,.94);
            look(p,0,.26*back,-.2*(s||1)*back);
            p.eyes.happy=.8*back;
        },.188),
        landing:[-158,.573,.787,32],
        wind:whirl(-5,9),
        spinFall(p,t,spin,flat,rise) {
            // Float with clasped paws, sculling with the hind feet.
            for (const side of [-1,1]) {
                const arm=side>0 ? p.legFL : p.legFR;
                const foot=side>0 ? p.legBL : p.legBR;
                arm.x=mix(arm.x,p.chest.x+side*5.7,flat);
                arm.y+=4*flat;
                foot.z+=side*7*sin(t*6)*flat;
            }
            p.head.pitch-=.17*flat;
            wash(p,t,rise);
        },
        purr360(p,t,joy) {
            const steps=pivot(p,t,5,8,.14,.813,true);
            pair(p,joy,6,19+5*cos(steps),22,.91);
            bow(p,-9*joy,-6*joy);
            p.pelvis.y-=7*joy;
            lean(p,5*joy*sin(steps),-.32*joy);
            // A paddle sweeps close to level, with the tip clearing the floor.
            flag(p,t,.025+.045*cos(steps),.29+.08*cos(steps-.15),.52,.42);
            wag(p,steps*.5,.28*joy,.23);
        },
        stretch(p,t,h) {
            bow(p,4*cos(t),5);
            look(p,.24*sin(t),-.2*h);
            p.pelvis.x-=5*sin(t);
            p.chest.x+=4*sin(t);
            wag(p,t,.36);
        },
        meow(p,t,f) {
            call(p,f,.83+.17*cos(3*t),8,-.33,2);
            pair(p,f,6,18+5*swell(t*3),23,.94);
            lean(p,-4*f,.29*f);
            p.eyes.happy=f;
            p.pelvis.y-=6*f;
        },
        roll(p,t,over) {
            barrel(p,t,17,-.29);
            p.legFL.x-=3*over;
            p.legFR.x+=3*over;
            p.legBL.z-=6*over;
            p.tail.side-=.29*sin(t);
        }
    });

    // Capybara. Heavy, level and unhurried. The faintest ear flick is the
    // punch line after the slowest blink in the cast.
    function soak(p,t,at,span) {
        const relax=bump(t,at,span);
        bow(p,5*relax,3*relax);
        p.eyes.open*=1-ss(.24,.8,relax);
        p.earR.pitch+=.54*bump(t,at+.061,.072);
        p.earL.splay+=.36*bump(t,at+.146,.07);
    }
    pet('capybara',{
        breath:[.76,.62,.083],
        idle(p,t) {
            const relax=bump(t,.289,.234);
            bow(p,1.48*relax,.63*relax);
            p.eyes.open*=1-ss(.28,.94,relax);
            p.earR.pitch+=.176*bump(t,.427,.097);
            look(p,.082*bump(t,.673,.25),-.056,-.064*relax);
            p.head.y-=2;
        },
        walk:gait(28,.742,[0,.5,.185,.685],6,5,(p,t)=>{
            const shift=sin(t-.14);
            p.pelvis.y=27+.73*cos(2*t);
            p.chest.y=29+.67*sin(2*t);
            p.head.y=48+.53*cos(2*t-.12);
            p.head.z=27;
            p.head.pitch=.045*sin(2*t);
            lean(p,2.74*shift,.06*shift);
            p.earL.pitch+=.18*swell(t);
        }),
        run:gait(46,.483,[.01,.51,.49,.99],7,7,(p,t)=>{
            const step=swell(2*t);
            p.chest.y=28+3*step;
            p.head.y=45+2*swell(2*t-.094);
            p.head.z=31;
            p.pelvis.y=28+2.3*swell(2*t+.137);
            p.head.pitch=0;
            ears(p,.18+.13*step);
        }),
        sit(p,t) {
            const sink=bump(t,.351,.278);
            bow(p,2.28*sink,1.08*sink);
            p.head.roll-=.087*sink;
            p.eyes.open*=1-ss(.21,.86,sink);
            p.pelvis.y-=1.02*sink;
            p.earL.splay+=.164*bump(t,.55,.128);
        },
        loading(p,t) {
            p.head.yaw-=.36;
            p.head.roll-=.14;
            p.eyes.lookY=.9;
            p.eyes.lookX=.52*sin(2*t);
            p.earL.pitch-=.52*bump(t,.15,.072);
            p.earR.pitch-=.54*bump(t,.64,.073);
            soak(p,t,.39,.21);
        },
        lieDown:settle(.58,.68,.56,(p,t)=>{
            p.eyes.open*=1-ss(.314,.53,t);
            p.pelvis.y-=1.13*bump(t,.699,.205);
            p.earR.pitch+=.184*bump(t,.824,.106);
        }),
        sleep(p,t) {
            p.head.yaw=.26;
            p.head.roll=.038;
            p.head.pitch=.035;
            p.head.x=0;
            p.head.z+=7;
            p.pelvis.x=1;
            p.legBL.z-=6;
            p.legBR.z-=6;
            pair(p,1,9,0,15,.95);
            p.earL.pitch+=.34*bump(t,.48,.084);
        },
        wake:settle(.67,.57,.45,(p,t)=>{
            const reluctant=win(t,.32,.83,.21);
            p.eyes.open*=1-.87*reluctant;
            bow(p,6*reluctant,5*reluctant);
            p.earR.splay+=.49*bump(t,.32,.087);
            p.earL.splay+=.49*bump(t,.73,.083);
            p.head.pitch-=.23*bump(t,.89,.11);
        }),
        tap:strike(21,29,24,(p,t,s,up,hit,back)=>{
            // One small, extremely deliberate stamp.
            p.head.y-=5*up;
            p.chest.y-=4*up;
            p.head.pitch-=.14*hit;
            p.eyes.open*=1-.92*hit;
            p.earL.pitch+=.58*back;
            if(s) lean(p,2*s*up,.14*s*up);
        },.178),
        landing:[139,.584,.821,43],
        wind:whirl(6,5),
        spinFall(p,t,spin,flat,rise) {
            p.head.roll-=.18*spin;
            p.legFL.y+=5*flat;
            p.legFR.y+=5*flat;
            p.legBL.z-=5*flat;
            p.legBR.z-=5*flat;
            p.earL.pitch+=.61*bump(t,.784,.05);
            bow(p,7*rise);
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,-7,6,.073,.937);
            p.head.pitch-=.25*joy;
            p.head.y-=joy*(5+1.3*cos(n*2));
            lean(p,3*joy*sin(n),.14*joy);
            p.earR.splay+=.53*bump(t,.809,.084);
        },
        stretch(p,t,h) {
            p.eyes.open*=1-.96*win(t,.17,.83,.22);
            p.pelvis.y-=4*swell(t);
            bow(p,4*swell(t),4);
            p.earR.pitch+=.54*bump(t,.73,.092);
            p.head.pitch-=.12*h;
        },
        meow(p,t,f) {
            call(p,f,.41+.27*swell(1.3*t),3,-.17,5);
            p.eyes.open*=1-.93*f;
            p.earL.pitch+=.53*f*swell(2*t);
            p.head.roll-=.12*f;
        },
        roll(p,t,over) {
            barrel(p,t,15,.49);
            p.head.z+=5*over;
            p.eyes.open*=1-.89*over;
            p.root.squash-=.065*swell(t*2);
        }
    });

    // Giant panda. The haunches spread to make a seat. Pass a snack from
    // one black paw to the other and lose balance when reaching too far.
    function sitBear(p,t) {
        const rock=sin(t);
        lean(p,1.82*rock,-.071*rock);
        for (const side of [-1,1]) {
            paw(p,side,1,12,12+side*1.36*rock,21,.81);
            const heel=side>0 ? p.legBL : p.legBR;
            heel.x=side*20;
            heel.z=14;
        }
    }
    pet('giantPanda',{
        breath:[1.37,.42,.053],
        idle(p,t) {
            // Lean into a broad forefoot with the heels still planted.
            const shift=bump(t,.296,.241);
            lean(p,2.37*shift,.123*shift);
            p.head.yaw-=.11*shift;
            p.earR.pitch+=.149*bump(t,.404,.131);
            p.legFL.x+=2;
            p.legFR.x-=2;
        },
        walk:gait(31,.703,[.026,.526,.165,.665],9,7,(p,t)=>{
            const roll=sin(t-.05);
            p.chest.roll=.21*roll;
            p.pelvis.roll=-.073*roll;
            p.pelvis.x+=3*roll;
            lean(p,-5*roll,.18*roll);
            bow(p,2*swell(2*t-.1),2);
        }),
        run:gait(53,.395,[0,.19,.51,.32],10,10,(p,t)=>{
            const rock=cos(t);
            p.chest.roll=.19*rock;
            p.pelvis.x-=3*rock;
            lean(p,6*rock,-.16*rock);
            bow(p,4*swell(t-.2),1);
            ears(p,.17*swell(2*t));
        }),
        sit(p,t) {
            sitBear(p,t);
            const bite=bump(t,.591,.23);
            paw(p,1,bite,8,29,24,.96);
            bow(p,4.53*bite,2.8*bite);
            look(p,-.128*bite,.14*bite);
            p.mouth.open=.32*bite*swell(4.24*t);
            p.eyes.happy=.63*bite;
        },
        loading(p,t) {
            sitBear(p,t);
            const pass=sin(3*t);
            pair(p,1,7,23,23,.92);
            p.legFL.y+=6*pass;
            p.legFR.y-=6*pass;
            p.head.yaw-=.43;
            p.eyes.lookX=.83*pass;
            p.head.roll+=.22*pass;
        },
        lieDown:settle(.458,.683,.771,(p,t)=>{
            const tip=bump(t,.62,.309);
            lean(p,3.42*tip,.134*tip);
            paw(p,1,tip,16,3,15);
            paw(p,-1,tip,9,8.4,21);
            p.legBR.y+=2*tip;
        }),
        sleep(p,t) {
            p.head.yaw-=.52;
            p.head.roll+=.36;
            p.head.y+=4;
            p.legBR.x-=9;
            p.legBR.z+=10;
            paw(p,1,1,14,4,25,.96);
            paw(p,-1,1,8,4,8,.9);
            p.legFR.z+=4*bump(t,.682,.095);
        },
        wake:settle(.68,.56,.31,(p,t)=>{
            const rock=win(t,.15,.75,.205);
            p.root.roll+=.27*rock*sin(2*t);
            p.legBR.y+=11*bump(t,.31,.19);
            paw(p,-1,bump(t,.37,.21),18,21,19);
            paw(p,1,bump(t,.613,.17),20,17,21);
            lean(p,7*rock*cos(2*t));
            bow(p,8*bump(t,.79,.152));
        }),
        tap:strike(29,47,15,(p,t,s,up,hit,back)=>{
            p.legBL.x+=6*up;
            p.legBR.x-=6*up;
            p.pelvis.y-=5*up;
            if (s) paw(p,-s,up,8,18,16);
            p.root.squash-=.08*hit;
            bow(p,4*hit,3*hit);
            p.head.roll+=(s||1)*.35*back;
        }),
        landing:[-164,.56,.814,28],
        wind:whirl(-5,7),
        spinFall(p,t,spin,flat,rise) {
            p.pelvis.roll+=.24*spin;
            p.legFR.y+=6*flat;
            p.legBL.z+=8*flat;
            p.legBR.z-=7*flat;
            p.head.roll+=.15*flat;
            p.root.roll+=.12*flat;
            lean(p,7*rise,-.3*rise);
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,5,10,.092,.89);
            const rock=sin(n-.16)*joy;
            lean(p,6*rock,.24*rock);
            p.pelvis.x-=4*rock;
            flag(p,t,.98+.24*cos(n),.32,.18-.34*rock,-.16);
            bow(p,6*joy*swell(n),2*joy);
            paw(p,1,bump(t,.866,.117),18,31,23);
        },
        stretch(p,t,h) {
            const rock=sin(t);
            lean(p,7*rock,.22*rock);
            p.legBL.x+=6+2*rock;
            p.legBR.x-=6-2*rock;
            p.legBL.y+=6*swell(t);
            p.legBR.y+=6*swell(t-.5);
            bow(p,5*swell(t),-2*h);
        },
        meow(p,t,f) {
            pair(p,f,8,22,20,.94);
            p.pelvis.y-=7*f;
            lean(p,4*f,.34*f);
            call(p,f,.72+.28*cos(2*t),6,-.27);
            p.eyes.happy=f;
        },
        roll(p,t,over) {
            barrel(p,t,11,.37);
            p.root.roll+=.42*over;
            p.legBR.z+=8*over;
            p.legFR.x-=8*over;
            p.head.roll-=.26*over;
            lift(p,5*over);
        }
    });

    // Grey wolf. Nose to the trail, then a head-high stop to listen.
    // The muzzle, chest and ears rise in order when a howl builds.
    pet('wolf',{
        breath:[1.12,.38,.038],
        tail:{rest:[-.55,.4,.28,.37],seat:[1.6,-.66],focus:[-.31,.47],call:[.38,.55]},
        idle(p,t) {
            const listen=bump(t,.277,.193);
            p.earR.pitch-=.23*bump(t,.187,.124);
            p.earL.splay+=.133*bump(t,.294,.151);
            look(p,-.18*listen,-.107*listen,-.039*listen);
            bow(p,-2.38*listen,-.97*listen);
            p.tail.curlSide+=.129*bump(t,.414,.229);
        },
        walk:gait(49,.605,[.03,.53,.422,.922],9,8,(p,t)=>{
            // Hind paws track the narrow line of the forepaws.
            for (const foot of [p.legFR,p.legFL,p.legBR,p.legBL]) foot.x*=.72;
            bow(p,8+2*cos(2*t),6);
            p.head.pitch+=.13;
            p.head.yaw=.14*sin(t);
            p.earR.pitch-=.17*swell(t);
            p.tail.side*=.68;
        }),
        run:gait(99,.287,[.012,.11,.437,.533],14,13,(p,t)=>{
            const flight=swell(t+.163);
            bow(p,6-2*flight,7*flight);
            p.head.pitch=-.12+.057*cos(t);
            p.pelvis.z-=5*flight;
            p.chest.z+=3*flight;
            ears(p,.47+.31*flight,.16);
            p.tail.curlUp-=.19*flight;
        }),
        sit(p,t) {
            const listen=bump(t,.286,.201);
            p.earR.pitch-=.189*listen;
            p.earL.splay+=.108*bump(t,.329,.151);
            look(p,-.2*listen,-.083*listen,-.083*listen);
            p.head.y+=1.66*listen;
            p.tail.curlSide+=.123*sin(t);
        },
        loading(p,t) {
            const turn=sin(t);
            look(p,-.42+.32*turn,-.18,.12*turn);
            p.earL.pitch-=.61*swell(2*t);
            p.earR.pitch-=.61*swell(2*t-.36);
            p.eyes.lookX=.68*sin(2*t);
            p.tail.curlSide+=.6*sin(t-.14);
        },
        lieDown:settle(.482,.657,.807,(p,t)=>{
            const check=bump(t,.487,.211);
            look(p,-.223*check,-.074*check);
            paw(p,-1,bump(t,.614,.239),10,1.61,29,.1);
            paw(p,1,bump(t,.723,.232),8,1.76,27,.1);
            p.earR.pitch-=.17*bump(t,.789,.18);
        }),
        sleep(p,t) {
            p.head.yaw=.22;
            p.head.x=1;
            p.head.z+=7;
            p.head.y+=3;
            p.head.roll-=.13;
            paw(p,1,1,6,0,27,.3);
            paw(p,-1,1,10,0,34,.13);
            p.tail.side-=.72;
            p.tail.curlSide-=1.75+.21*sin(t);
            p.earR.pitch-=.53*bump(t,.56,.084);
        },
        wake:settle(.618,.435,.245,(p,t)=>{
            p.earL.pitch-=.67*bump(t,.13,.103);
            p.earR.splay+=.37*bump(t,.223,.143);
            const scan=win(t,.18,.653,.174);
            look(p,-.66*scan,-.29*scan,-.093*scan);
            bow(p,-5*scan,-4*scan);
            paw(p,1,bump(t,.718,.175),9,16,26);
            p.tail.curlSide-=.69*scan;
        }),
        tap:strike(27,44,28,(p,t,s,up,hit,back)=>{
            const side=s||1;
            p.pelvis.z-=6*up;
            p.chest.z+=5*hit;
            p.head.z+=9*hit;
            p.head.pitch-=.17*hit;
            ears(p,.54*up,-.21*back);
            look(p,side*.23*back);
            p.tail.side-=side*.37*up;
        },.201),
        landing:[145,.583,.756,38],
        wind:whirl(5,12),
        spinFall(p,t,spin,flat,rise) {
            ears(p,.52*spin,.37*flat);
            p.legBL.z-=8*flat;
            p.legFR.z+=7*flat;
            p.head.pitch+=.14*flat;
            p.earL.pitch-=.62*rise;
            look(p,-.44*rise,-.26*rise);
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,7,11,.13,.819);
            p.head.yaw+=.52*joy;
            p.chest.y+=3*joy;
            p.head.y+=joy*(4+1.44*cos(2*n));
            flag(p,t,.34+.091*cos(n),.37+.15*sin(n-.18),.54,.41);
            wag(p,n*.5,.35*joy,.18);
            look(p,0,-.41*bump(t,.812,.151));
        },
        stretch(p,t,h) {
            p.head.z+=6*h;
            p.head.pitch-=.34*h;
            p.pelvis.z-=4*swell(t);
            p.earL.pitch-=.56*bump(t,.23,.164);
            p.tail.lift-=.72;
            wag(p,t,.24);
        },
        meow(p,t,f) {
            const song=.86+.14*sin(1.54*t);
            p.chest.y+=4*f;
            p.head.z-=6*f;
            call(p,f,song,10,-.52);
            ears(p,.58*f*song,.27*f);
            p.eyes.open*=1-.97*f;
            p.tail.curlSide+=.66*f;
        },
        roll(p,t,over) {
            p.root.pitch+=.29*sin(t);
            p.tail.side-=.48*over;
            p.legBL.z-=9*over;
            p.legFR.z+=6*over;
            ears(p,.65*over);
        }
    });

    // Lion. Let the mane follow through after the chest stops turning.
    // Broad rests and lazy, open-mouthed yawns between short bursts.
    function toss(p,t,k) {
        p.head.roll+=.274*k*sin(t);
        p.head.yaw+=.226*k*sin(t-.12);
        p.head.y+=5*k;
        p.earL.splay+=.4*k*swell(t-.2);
        p.earR.splay+=.4*k*swell(t+.3);
        p.tail.curlSide+=.53*k;
    }
    pet('lion',{
        breath:[1.26,.33,.062],
        tail:{rest:[-.552,.91,.581,.426],seat:[1.72,-.63],focus:[-.17,.89],call:[.23,1.08]},
        idle(p,t) {
            // A slow shift of the mane and a much lighter flick at the tuft.
            const settle=bump(t,.309,.23);
            p.head.y-=1.91*settle;
            p.head.roll+=.084*settle;
            p.earR.pitch+=.17*bump(t,.235,.12);
            p.tail.curlUp+=.18*bump(t,.424,.191);
            p.tail.curlSide+=.196*bump(t,.563,.147);
        },
        walk:gait(43,.658,[.07,.57,.312,.812],10,8,(p,t)=>{
            const shift=sin(t-.12);
            p.chest.roll=.131*shift;
            p.pelvis.x-=2.23*shift;
            p.head.y+=5;
            p.head.z-=3;
            p.head.roll=-.12*sin(t-.23);
            p.tail.curlUp+=.43*swell(t-.37);
        }),
        run:gait(83,.34,[.037,.166,.563,.472],14,12,(p,t)=>{
            const reach=swell(t+.09);
            bow(p,5-6*reach,5*reach);
            p.chest.y+=4*reach;
            p.head.roll=.094*sin(t-.18);
            ears(p,.38*reach,.21);
            p.tail.lift+=.38*reach;
            p.tail.curlUp+=.53*sin(t-.11);
        }),
        sit(p,t) {
            const yawn=bump(t,.595,.251);
            p.mouth.open=.836*yawn;
            p.head.y+=2.87*yawn;
            p.chest.y+=1.79*yawn;
            look(p,-.148*yawn,-.308*yawn,-.09*yawn);
            p.eyes.open*=1-.98*yawn;
            p.tail.curlUp+=.172*bump(t,.286,.186);
            p.earL.splay+=.114*bump(t,.227,.118);
        },
        loading(p,t) {
            p.head.yaw-=.39;
            look(p,.22*sin(t),-.22,.18*cos(t));
            p.eyes.lookX=.71*sin(3*t);
            p.tail.curlUp+=.91*swell(t*2);
            p.earL.pitch+=.46*bump(t,.422,.087);
            p.earR.pitch+=.46*bump(t,.784,.079);
        },
        lieDown:settle(.451,.586,.798,(p,t)=>{
            const weight=bump(t,.674,.261);
            pair(p,weight,13,1.32,29,.1);
            p.head.z+=1.58*weight;
            p.tail.curlUp+=.218*weight;
            p.head.roll-=.139*weight;
        }),
        sleep(p,t) {
            p.head.yaw=.08;
            p.head.roll=-.26;
            p.head.z+=5;
            p.head.x=-4;
            p.legBL.x+=6;
            paw(p,-1,1,13,0,29,.2);
            paw(p,1,1,7,0,34,.3);
            p.tail.side-=.43;
            p.tail.curlSide-=1.29;
            p.tail.curlUp+=.54*bump(t,.71,.13);
        },
        wake:settle(.671,.502,.364,(p,t)=>{
            const yawn=bump(t,.408,.271);
            p.eyes.open*=1-.95*yawn;
            p.mouth.open=yawn;
            p.head.pitch-=.57*yawn;
            p.head.y+=6*yawn;
            pair(p,yawn,13,0,35,.12);
            toss(p,t*4,bump(t,.747,.219));
        }),
        tap:strike(35,48,16,(p,t,s,up,hit,back)=>{
            bow(p,-6*up+5*hit,3*hit);
            p.head.yaw-=s*.29*up;
            p.head.roll+=.22*(s||1)*back;
            p.chest.roll+=s*.17*up;
            p.eyes.open*=1-.81*hit;
            p.tail.curlUp+=.96*hit;
            p.tail.curlSide-=.81*back;
        }),
        landing:[-151,.566,.812,34],
        wind:whirl(-5,10),
        spinFall(p,t,spin,flat,rise) {
            toss(p,t*5,.74*spin);
            p.head.roll-=.19*flat;
            p.legFL.z+=7*flat;
            p.legFR.z+=7*flat;
            p.legBR.x+=6*flat;
            p.earR.splay+=.47*rise;
            p.head.y+=6*rise;
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,-6,11,.154,.858);
            p.chest.y+=5*joy;
            p.head.y+=6*joy;
            p.head.pitch-=.25*joy;
            flag(p,t,.14+.086*cos(n),1.25+.28*sin(n*.5),-.56,-.71+.49*sin(n*.5-.19));
            toss(p,t*4,bump(t,.786,.185));
        },
        stretch(p,t,h) {
            const yawn=swell(t);
            p.mouth.open=yawn;
            p.eyes.open*=1-.96*yawn;
            p.head.pitch-=.38*yawn+.16*h;
            p.legBR.x-=4;
            p.legBL.x+=4;
            p.tail.curlUp+=.88*sin(t);
        },
        meow(p,t,f) {
            const roar=.875+.125*sin(3*t);
            call(p,f,roar,9,-.42,6);
            p.chest.y+=6*f;
            p.eyes.happy=.92*f;
            p.legFR.x-=4*f;
            p.legFL.x+=4*f;
            toss(p,3*t,.47*f);
        },
        roll(p,t,over) {
            p.root.pitch-=.38*sin(t);
            p.head.y+=4*over;
            p.head.roll-=.34*over;
            p.tail.side+=.64*sin(t);
            lift(p,5*over);
        }
    });

    // Tiger. Watch from low cover, transfer the weight one shoulder at a
    // time, gather both hind legs and spring. Only the banded tip gives away
    // the ambush before the shoulders start to move.
    function stalk(p,k) {
        bow(p,11*k,5*k);
        p.pelvis.y-=3*k;
        p.head.pitch-=.14*k;
        ears(p,.24*k,.32*k);
    }
    pet('tiger',{
        breath:[.92,.365,.031],
        tail:{rest:[-.45,.706,.42,.51],seat:[1.68,-.58],focus:[-.19,.68],call:[.17,.91]},
        idle(p,t) {
            const watch=win(t,.132,.528,.179);
            stalk(p,.24*watch);
            p.head.yaw-=.123*bump(t,.293,.193);
            p.tail.wave=.195*bump(t,.325,.211);
            p.tail.phase=TAU*t*2;
        },
        walk:gait(45,.635,[.024,.524,.353,.853],9,8,(p,t)=>{
            const roll=sin(t-.128);
            stalk(p,.72);
            p.chest.roll=.19*roll;
            p.pelvis.roll=-.11*roll;
            p.head.y=41+1.1*cos(2*t);
            p.head.x=1.36*roll;
            p.tail.curlSide+=.42*sin(t-.36);
            p.tail.wave+=.22;
        }),
        run:gait(96,.261,[.065,.124,.542,.459],14,13,(p,t)=>{
            const launch=swell(t+.14);
            bow(p,9-6*launch,6*launch);
            p.chest.roll=.134*sin(t);
            p.head.pitch-=.127;
            p.chest.z+=6*launch;
            p.pelvis.z-=6*launch;
            p.pelvis.y+=6*swell(t-.11);
            p.tail.lift-=.23*launch;
            ears(p,.62*launch,.21);
        }),
        sit(p,t) {
            const lick=win(t,.364,.913,.228);
            paw(p,1,lick,10,31+2.1*cos(3*t),23,.91);
            bow(p,5.12*lick,3.77*lick);
            p.mouth.open=.31*lick*swell(t*4);
            p.eyes.open*=1-.91*lick;
            look(p,-.122*lick,.16*lick,-.079*bump(t,.265,.17));
            p.tail.wave=.172*bump(t,.317,.243);
            p.tail.phase=TAU*t*2;
        },
        loading(p,t) {
            const track=sin(t*2);
            bow(p,5,4);
            p.head.yaw=-.27*track;
            p.head.roll=.18*sin(t*2-.16);
            p.eyes.lookX=-.86*sin(t*2+.08);
            p.tail.phase=TAU*5*t;
            p.tail.wave=.6*swell(t*2);
            paw(p,-1,bump(t,.65,.21),10,20,24);
        },
        lieDown:settle(.672,.495,.711,(p,t)=>{
            const prowl=bump(t,.567,.259);
            stalk(p,.166*prowl);
            paw(p,-1,prowl,8,1,29,.22);
            paw(p,1,bump(t,.706,.229),12,2.26,21,.72);
            p.tail.curlSide-=.261*prowl;
        }),
        sleep(p,t) {
            p.head.x+=4;
            p.head.yaw+=.21;
            p.head.roll+=.25;
            p.pelvis.x+=4;
            paw(p,1,1,16,0,18,.85);
            paw(p,-1,1,8,0,9,.95);
            p.tail.curlSide+=.26;
            p.tail.phase=TAU*t*3;
            p.tail.wave=.41*bump(t,.66,.15);
        },
        wake:settle(.371,.644,.537,(p,t)=>{
            const gather=bump(t,.618,.278);
            p.pelvis.y+=8*gather;
            stalk(p,gather);
            p.chest.y-=4*gather;
            pair(p,gather,11,0,34,.21);
            const step=bump(t,.823,.16);
            paw(p,1,step,10,12,26);
            p.tail.wave+=.75*gather;
            p.tail.phase+=TAU*t*3;
        }),
        tap:strike(31,42,29,(p,t,s,up,hit,back)=>{
            p.pelvis.y-=5*up;
            p.pelvis.z-=6*up;
            p.head.y-=7*up;
            p.chest.z+=6*hit;
            p.head.z+=8*hit;
            p.chest.roll+=.16*s*up;
            ears(p,.59*up,.34*hit);
            p.tail.lift+=.76*hit;
            p.tail.curlSide-=.93*(s||1)*back;
        },.187),
        landing:[156,.578,.765,32],
        wind:whirl(4,12),
        spinFall(p,t,spin,flat,rise) {
            p.chest.roll+=.16*spin;
            p.legFL.x-=6*flat;
            p.legBR.z-=7*flat;
            p.legBL.y+=4*flat;
            p.tail.phase+=TAU*t*3;
            p.tail.wave+=.45*flat;
            stalk(p,.63*rise);
        },
        purr360(p,t,joy) {
            const crouch=bump(t,.153,.126)+bump(t,.567,.128);
            stalk(p,crouch);
            const air=hop(p,t,.177,.519,-.5,16)+hop(p,t,.58,.893,-.5,11);
            pair(p,air,11,11,29);
            p.pelvis.y+=6*air;
            look(p,-.46*joy,-.14*air);
            flag(p,t,.31-.13*air,.88-.53*air,-.61+.19*cos(t*2),-.52-.29*sin(2*t-.11));
        },
        stretch(p,t,h) {
            const roll=sin(t);
            p.chest.roll+=.16*roll;
            p.pelvis.roll-=.13*roll;
            p.head.pitch-=.13+.19*h;
            bow(p,5*swell(t),6);
            p.tail.phase=TAU*3*t;
            p.tail.wave=.61*swell(t);
        },
        meow(p,t,f) {
            const chuff=swell(2.35*t);
            call(p,f,.67+.33*chuff,4,-.23,9);
            p.chest.y+=4*f*chuff;
            p.head.roll-=.22*f;
            ears(p,.43*f,.34*f*chuff);
            p.eyes.open*=1-.78*f;
            p.tail.wave+=.48*f;
        },
        roll(p,t,over) {
            p.root.roll-=.31*over;
            p.head.yaw+=.32*over;
            p.legBL.z-=8*over;
            p.legFR.z+=8*over;
            p.tail.curlSide-=.93*over;
        }
    });
}
