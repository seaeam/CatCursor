'use strict';

function smallMoves({pet,gait,settle,strike,pivot,hop,whirl,call,look,lean,bow,paw,pair,ears,lift,flag,
    sin,cos,swell,win,bump,ss,mix,frac,TAU}) {
    // These two torsos shorten considerably when they curl up. Place the
    // little feet relative to the moving hips, including the sideways roll.
    function foldFeet(p,w,spread,height,reach,kick) {
        for (const side of [-1,1]) {
            const leg=side>0 ? p.legBL : p.legBR;
            leg.x=mix(leg.x,p.pelvis.x+side*spread,w);
            leg.y=mix(leg.y,p.pelvis.y-height+side*kick,w);
            leg.z=mix(leg.z,p.pelvis.z-reach-side*kick,w);
            leg.curl=mix(leg.curl,.63,w);
        }
    }
    // On the hamster rig tail.wave inflates the cheeks and tail.phase
    // twitches the nose. Let each cheek fill before the paws drop away.
    function nibble(p,t,w) {
        const chew=cos(t);
        pair(p,w,6,23+3*chew,26,1);
        p.head.pitch+=w*(.14-.11*chew);
        p.head.y-=w*(3-1.7*chew);
        p.tail.wave=w*(.81+.19*sin(t-.23));
        p.tail.phase=TAU*t;
    }
    pet('hamster',{
        breath:[1.42,.44,.038],
        idle(p,t) {
            // The cheeks and nose can move without lifting the whole torso.
            const sniff=bump(t,.213,.11)+.46*bump(t,.366,.096);
            p.tail.wave=.257*sniff;
            p.tail.phase=TAU*4*t;
            p.head.pitch-=.06*sniff;
            look(p,.115*bump(t,.583,.18));
        },
        walk:gait(22,.61,[0,.5,.23,.73],6,5,(p,t)=>{
            const pass=sin(t-.125);
            p.tail.wave=.52*swell(t-.125);
            p.tail.phase=TAU*(2*t-.25);
            p.chest.x+=3*pass;
            p.head.roll-=.12*pass;
        }),
        run:gait(43,.33,[0,.056,.49,.53],8,7,(p,t)=>{
            const spring=swell(2*t);
            lift(p,3*spring);
            p.root.squash=.91+.14*spring;
            p.tail.wave=.41+.36*cos(2*t-.22);
            p.tail.phase=TAU*t;
            pair(p,.66*bump(t,.34,.16),6,13,19,.74);
        }),
        sit(p,t) {
            const puff=bump(t,.272,.156);
            p.tail.phase=TAU*5*t;
            p.tail.wave=.41*puff;
            p.legFR.y+=1.72*puff;
            const wash=win(t,.41,.891,.174);
            const side=sin(t*3);
            paw(p,1,wash,12,27+2.71*side,25,.96);
            paw(p,-1,wash,12,27-2.71*side,25,.96);
            p.head.roll+=.097*side*wash;
            p.eyes.open*=1-.97*wash;
        },
        loading(p,t) {
            const stash=win(t,.09,.82,.18);
            nibble(p,7*t,stash);
            p.head.yaw-=.44*bump(t,.48,.205);
            p.legFL.x+=9*bump(t,.59,.16);
            p.legFR.x-=9*bump(t,.31,.16);
        },
        lieDown:settle(.52,.68,.73,(p,t)=>{
            const tuck=bump(t,.586,.226);
            p.head.pitch+=.139*tuck;
            p.tail.wave+=.22*tuck;
            p.root.squash-=.037*bump(t,.757,.182);
        }),
        sleep(p,t) {
            p.tail.wave=.28+.63*bump(t,.56,.22);
            p.tail.phase=5*TAU*t;
            p.head.y+=1.47*swell(t);
            p.pelvis.y+=2*swell(t);
            p.earR.splay+=.42*bump(t,.69,.11);
        },
        wake:settle(.67,.37,.26,(p,t)=>{
            const wash=win(t,.285,.74,.14);
            pair(p,wash,10,25+5*sin(5*t),22,.84);
            lean(p,4*wash*sin(4*t),.18*wash*sin(4*t));
            p.eyes.open*=1-.96*wash;
            p.tail.wave=.82*wash;
            p.tail.phase=TAU*8*t;
        }),
        tap:strike(21,33,25,(p,t,s,up,hit,back)=>{
            const grab=s || 1;
            paw(p,grab,back,6,22,24,1);
            if (!s) paw(p,-1,back,6,22,24,1);
            p.tail.wave=.92*back;
            p.tail.phase=TAU*3*t;
            bow(p,5*hit,2*up);
        },.197),
        landing:[159,.56,.8,29],
        wind:whirl(6,6),
        spinFall(p,t,spin,flat,rise) {
            p.tail.wave=.87*spin+.76*flat;
            p.tail.phase=11*TAU*t;
            p.head.roll+=.23*flat;
            const tuck=ss(.43,1.58,Math.abs(CatPose.wrap(p.root.roll)));
            foldFeet(p,tuck,12,25,3,.94*flat*sin(11*t));
            for(const side of [-1,1]) {
                const hand=side>0 ? p.legFL : p.legFR;
                // Keep the flutter on either side of the bib, clear of
                // the cheeks even when the nearer wrist comes forward.
                hand.x=mix(hand.x,p.chest.x+side*12,tuck);
                hand.y=mix(hand.y,p.chest.y-25+1.35*side*sin(13*t),tuck);
                hand.z=mix(hand.z,p.chest.z-6.5,tuck);
            }
            bow(p,5*rise);
        },
        purr360(p,t,joy) {
            pivot(p,t,6,6,.08,.78,true);
            p.pelvis.y-=6*joy;
            p.chest.y+=7*joy;
            nibble(p,7*t,joy);
            p.head.roll+=.17*joy*sin(3*t);
            lift(p,7*bump(t,.808,.12));
        },
        stretch(p,t,h) {
            p.chest.y+=8;
            p.pelvis.y-=6;
            bow(p,-5+3*sin(3*t),4*swell(t));
            p.tail.wave=.69+.28*cos(4*t);
            p.tail.phase=TAU*7*t;
            p.head.roll+=.22*sin(t)*(1-.44*h);
        },
        meow(p,t,f) {
            const squeak=swell(4*t);
            call(p,f,.34+.67*squeak,4,-.18,2);
            p.tail.wave+=.9*f*swell(4*t-.19);
            p.tail.phase+=f*1.14*sin(3*t);
            p.eyes.happy=.74*f;
        },
        roll(p,t,over) {
            p.root.pitch-=.36*sin(t);
            p.tail.wave=.58+.34*swell(2*t);
            p.tail.phase=TAU*t;
            lift(p,3*over);
            pair(p,over,6,14,12,.95);
        }
    });

    // The hind feet launch together. The long ears lag behind a landing
    // and one folds down a little earlier when the rabbit goes to sleep.
    function listen(p,w,side) {
        const a=side>0 ? p.earL : p.earR;
        a.splay+=.57*w;
        a.pitch+=.36*w;
        look(p,.22*w*side,-.16*w,.16*w*side);
        p.tail.wave+=.32*w;
    }
    pet('rabbit',{
        breath:[1.16,.56,.031],
        idle(p,t) {
            listen(p,.397*bump(t,.207,.149),1);
            listen(p,.27*bump(t,.672,.197),-1);
            p.tail.phase=TAU*4*t;
            p.head.y+=.98*bump(t,.281,.162);
        },
        walk(p,t) {
            const pass=sin(t-.125);
            p.earL.pitch+=.19*pass;
            p.earR.splay-=.21*pass;
            p.head.roll+=.09*pass;
            p.pelvis.y+=2.9*swell(t-.125);
        },
        run(p,t) {
            const air=bump(t,.352,.234);
            lift(p,5*air);
            p.legBL.z-=7*air;
            p.legBR.z-=7*air;
            p.earL.pitch+=.42*air;
            p.earR.pitch+=.48*bump(t,.395,.229);
            p.tail.wave+=.31*sin(t-.61);
        },
        sit(p,t) {
            listen(p,.348*bump(t,.262,.173),-1);
            const wash=bump(t,.562,.207);
            pair(p,wash,9,26+2*cos(3*t),26,.87);
            p.eyes.open*=1-.97*wash;
            p.head.pitch+=.2*wash;
            p.earR.pitch+=.34*wash;
            p.tail.phase=TAU*4*t;
        },
        loading(p,t) {
            listen(p,win(t,.02,.48,.17),1);
            listen(p,win(t,.515,.966,.18),-1);
            p.tail.phase=TAU*12*t;
            p.legFR.y+=9*bump(t,.575,.119);
            p.head.y+=4*swell(2*t);
        },
        lieDown:settle(.465,.596,.715,(p,t)=>{
            p.earL.pitch+=.39*bump(t,.539,.234);
            p.earR.pitch+=.34*bump(t,.675,.205);
            p.head.yaw-=.092*bump(t,.62,.24);
            p.tail.phase=TAU*3*t;
            p.legBR.z-=2.77*bump(t,.61,.23);
        }),
        sleep(p,t) {
            p.head.z+=2;
            p.earL.pitch+=.15;
            p.earR.pitch-=.29*bump(t,.71,.078);
            p.tail.wave+=.29*bump(t,.8,.081);
            p.tail.phase=4*TAU*t;
            p.legBR.z-=4*bump(t,.46,.12);
        },
        wake:settle(.42,.51,.325,(p,t)=>{
            p.earR.pitch-=1.12*bump(t,.187,.147);
            p.earL.pitch-=.83*bump(t,.29,.142);
            p.tail.phase=TAU*9*t;
            pair(p,bump(t,.54,.224),10,0,34,.19);
            const kick=bump(t,.72,.139);
            lift(p,9*kick);
            p.legBR.z-=9*kick;
            p.legBL.z-=9*kick;
            p.tail.wave+=.38*bump(t,.83,.138);
        }),
        tap:strike(21,37,24,(p,t,s,up,hit,back)=>{
            p.pelvis.y+=4*up;
            p.head.y+=5*up;
            ears(p,.43*up-.34*hit,.11*up);
            p.tail.wave+=.57*hit-.28*back;
            p.tail.phase=TAU*2*t;
            if (!s) pair(p,back,8,15,22,.86);
        },.199),
        landing:[-146,.584,.783,35],
        wind:whirl(-3,10,2),
        spinFall(p,t,spin,flat,rise) {
            ears(p,.61*spin,.47*spin);
            p.earR.splay+=.52*flat;
            p.earL.pitch+=.54*flat;
            const tuck=ss(.48,1.67,Math.abs(CatPose.wrap(p.root.roll)));
            foldFeet(p,tuck,13,26,4,2.84*flat*sin(t*8));
            for(const side of [-1,1]) {
                const hand=side>0 ? p.legFL : p.legFR;
                hand.x=mix(hand.x,p.chest.x+side*10,tuck);
                hand.y=mix(hand.y,p.chest.y-25,tuck);
                hand.z=mix(hand.z,p.chest.z-3+side*2,tuck);
            }
            p.tail.wave+=.49*rise;
            p.head.y+=5*rise;
        },
        purr360(p,t,joy) {
            // A binky, with a sideways hind-foot kick on the second leap.
            const first=hop(p,t,.11,.36,.5,19);
            const second=hop(p,t,.45,.77,.5,27);
            p.pelvis.roll+=.38*second;
            p.chest.roll-=.29*second;
            p.legBL.x+=10*second;
            p.legBR.x+=9*second;
            ears(p,.62*first+.91*second,.33*joy);
            p.tail.wave=.58*(first+second)-.34*bump(t,.814,.128);
            p.tail.phase=TAU*7*t;
        },
        stretch(p,t,h) {
            const reach=swell(t);
            p.head.z+=4*reach;
            p.pelvis.y+=4*reach;
            p.head.pitch-=.16*reach;
            p.earL.pitch+=.45*sin(t);
            p.earR.pitch+=.36*sin(t-.19);
            p.tail.wave=.21+.31*h;
            p.tail.phase=TAU*7*t;
        },
        meow(p,t,f) {
            // A pair of thumps, timed to the existing rabbit sound.
            const cycle=frac(t/1.08)*1.08;
            const stomp=f*(bump(cycle,.079,.076)+bump(cycle,.43,.088));
            const echo=f*(bump(cycle,.163,.086)+bump(cycle,.523,.086));
            p.legBL.y+=18*stomp;
            p.legBL.z-=5*stomp;
            p.pelvis.y+=4*stomp-4*echo;
            p.chest.y+=3*f-3*echo;
            p.head.pitch-=.17*f;
            p.tail.wave+=.66*echo;
            ears(p,-.18*f+.43*echo,-.09*f);
        },
        roll(p,t,over) {
            p.root.pitch-=.44*sin(t-.066);
            p.earL.pitch+=.22*sin(t);
            p.earR.pitch+=.25*sin(t-.17);
            p.tail.wave=.34*over;
            p.legBR.z-=5*over;
            lift(p,4*swell(t-.17));
        }
    });

    // The bun is the centre of mass. A soft compression travels from
    // the filling to the crown while the paws steady the two sides.
    function cradle(p,w,rock) {
        paw(p,1,w,22,19+rock,15,.75);
        paw(p,-1,w,22,19-rock,15,.75);
        lean(p,rock,-.058*rock);
    }
    pet('burgerHamster',{
        breath:[1.09,.51,.042],
        idle(p,t) {
            const snug=bump(t,.246,.173);
            p.root.squash-=.021*snug;
            p.head.pitch+=.069*snug;
            const nibble=win(t,.379,.853,.203);
            const chew=cos(t*5);
            pair(p,nibble,9,21-1.31*chew,25,.86);
            p.head.pitch+=nibble*(.121+.044*chew);
            p.head.y-=nibble*(1.9+.76*chew);
        },
        walk:gait(19,.65,[0,.5,.18,.68],6,6,(p,t)=>{
            const wobble=sin(t);
            lean(p,4.2*wobble,.17*sin(t-.13));
            p.pelvis.x-=3*wobble;
            p.root.squash=.96+.08*swell(2*t);
            p.head.z-=2;
        },2),
        run:gait(38,.3,[0,.02,.47,.505],8,6,(p,t)=>{
            const air=swell(2*t-.19);
            lift(p,3.2*air);
            p.root.squash=.932+.11*air;
            p.head.roll+=.18*sin(t-.16);
            cradle(p,.84*air,2*air*sin(t));
        }),
        sit(p,t) {
            const snug=bump(t,.239,.166);
            p.legFL.x+=2.5*snug;
            p.legFR.x-=2.5*snug;
            p.head.yaw+=.086*snug;
            cradle(p,.66*bump(t,.602,.242),1.09*sin(2*t));
        },
        loading(p,t) {
            const search=sin(t), bob=swell(2*t);
            cradle(p,1,3*search);
            p.legFR.y+=8*bob;
            p.head.y+=5*bob;
            p.head.yaw+=.31*search;
            p.root.squash=1-.09*swell(2*t-.21);
        },
        lieDown:settle(.47,.571,.691,(p,t)=>{
            const squash=bump(t,.682,.203);
            p.root.squash-=.045*squash;
            p.head.z-=1.38*squash;
            p.head.roll+=.109*bump(t,.758,.184);
        }),
        sleep(p,t) {
            p.head.yaw=.29;
            p.head.roll=.12*sin(t);
            p.head.z-=5;
            p.root.squash*=.935+.045*swell(t);
            pair(p,1,12,8+1.6*cos(t*2),22,.86);
            p.mouth.open=.26*bump(t,.59,.162);
        },
        wake:settle(.59,.49,.49,(p,t)=>{
            const pop=bump(t,.59,.158);
            p.root.squash+=.11*pop-.14*bump(t,.361,.13);
            lift(p,6*pop);
            cradle(p,win(t,.35,.85,.116),4*pop);
            p.head.pitch-=.29*pop;
            p.eyes.open*=1-.89*bump(t,.774,.083);
        }),
        tap:strike(21,31,27,(p,t,s,up,hit,back)=>{
            if (s) paw(p,-s,up,21,19,16,.82);
            p.head.z-=5*up;
            p.root.squash+=.07*up-.13*hit+.06*back;
            lean(p,-4*(s || 1)*up,-.22*(s || 1)*back);
            cradle(p,back,0);
        },.201),
        landing:[-151,.574,.812,39],
        wind:whirl(-5,7),
        spinFall(p,t,spin,flat,rise) {
            p.head.roll+=.19*spin*sin(6*t);
            p.root.squash-=.1*spin*swell(6*t);
            p.head.yaw+=.16*flat;
            p.head.pitch-=.17*flat;
            p.root.squash+=.08*rise;
            p.head.y+=5*rise;
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,-6,7,.15,.83,true);
            cradle(p,joy,4*sin(n)*joy);
            p.root.squash+=.089*sin(2*n)*joy;
            lift(p,4*swell(n)*joy);
            p.head.pitch-=.22*joy;
            p.mouth.open=.52*joy;
        },
        stretch(p,t,h) {
            p.pelvis.y-=7;
            p.chest.y+=6;
            p.head.y+=5;
            lean(p,5*sin(t),-.28*sin(t));
            bow(p,4*swell(2*t),4*h);
            p.pelvis.x-=4*sin(t);
        },
        meow(p,t,f) {
            const chew=swell(3*t);
            call(p,f,.62+.46*chew,5,-.14);
            p.root.squash-=.12*f*chew;
            p.head.roll+=.23*f*sin(t);
            p.eyes.happy=.84*f;
        },
        roll(p,t,over) {
            p.root.pitch+=.28*sin(2*t);
            p.root.squash=.96+.07*cos(2*t);
            p.head.roll+=.26*sin(t);
            p.head.y-=3*over;
            lift(p,3*swell(2*t));
        }
    });

    // Axolotl. A bend passes down the spine and into the tail fin.
    // The three pairs of gills open like fans and close with a short lag.
    function fan(p,w) {
        p.earL.splay+=.67*w;
        p.earR.splay+=.67*w;
        p.earL.pitch-=.39*w;
        p.earR.pitch-=.39*w;
    }
    function glide(p,t,w) {
        p.chest.x+=w*2.5*sin(t);
        p.head.yaw+=w*.19*sin(t+.13);
        p.pelvis.x+=w*3.2*sin(t-.35);
        p.tail.side+=w*.25*sin(t-.52);
        p.tail.curlSide+=w*.36*sin(t-.71);
    }
    pet('axolotl',{
        breath:[.88,.73,.064],
        idle(p,t) {
            const float=bump(t,.285,.212);
            fan(p,.331*float);
            p.head.y+=1.38*float;
            p.head.yaw+=.118*bump(t,.49,.257);
            p.tail.wave+=.073*float;
            p.tail.side+=.124*sin(t);
        },
        walk:gait(26,.74,[0,.5,.42,.92],4,4,(p,t)=>{
            p.head.y=48+.8*sin(t);
            p.chest.y=27;
            p.pelvis.y=26;
            p.head.x-=4*sin(t+.11);
            p.head.roll+=.12*sin(t);
            for (const q of [p.legFL,p.legFR,p.legBL,p.legBR]) q.x*=1.57;
        }),
        run:gait(47,.45,[0,.53,.54,.06],4,3,(p,t)=>{
            p.head.y=47+2*sin(t);
            p.chest.y=27+1.6*sin(t-.16);
            p.pelvis.y=25+1.7*sin(t-.42);
            p.chest.z=12;
            p.pelvis.z=-16;
            p.head.z=26;
            p.head.x-=5*sin(t+.16);
            p.tail.wave+=.23;
            fan(p,.59*swell(t));
            pair(p,.55,18,5,6,.36);
        }),
        sit(p,t) {
            const listen=bump(t,.313,.235);
            look(p,-.159*listen,-.054*listen);
            p.earL.splay+=.186*bump(t,.214,.149);
            p.earR.splay+=.193*bump(t,.299,.167);
            p.tail.wave+=.079*listen;
            p.head.roll-=.069*bump(t,.734,.2);
        },
        loading(p,t) {
            const pulse=swell(t*2);
            fan(p,pulse);
            p.earR.pitch+=.69*sin(2*t-.25);
            p.head.roll+=.19*sin(t);
            p.head.y+=5*pulse;
            p.legFL.x+=7*pulse;
            p.legFR.x-=7*pulse;
            p.tail.wave+=.38*pulse;
        },
        lieDown:settle(.55,.48,.69,(p,t)=>{
            const sink=bump(t,.592,.292);
            glide(p,t,.39*sink);
            fan(p,-.334*bump(t,.62,.25));
            p.legFL.x+=3.15*sink;
            p.legFR.x-=3.15*sink;
            p.head.pitch-=.073*sink;
        }),
        sleep(p,t) {
            p.head.yaw=.19;
            p.head.roll=.07;
            p.tail.side=1.17;
            p.tail.curlSide=1.65;
            p.legFL.x=16;
            p.legFR.x=-16;
            p.earL.pitch+=.42;
            p.earR.pitch+=.42;
            fan(p,.27*swell(t));
            p.tail.wave=.18+.09*swell(t);
        },
        wake:settle(.58,.4,.32,(p,t)=>{
            const swim=win(t,.162,.96,.19);
            fan(p,bump(t,.35,.21));
            glide(p,1.82*t,swim);
            bow(p,-4*bump(t,.54,.228));
            p.tail.wave+=.49*swim;
            p.tail.phase+=2*TAU*t;
            p.legFR.x-=6*swim;
        }),
        tap:strike(20,23,26,(p,t,s,up,hit,back)=>{
            const side=s || 1;
            fan(p,.87*up-.36*hit);
            p.earL.pitch+=.39*side*back;
            p.head.z+=4*hit;
            p.head.roll-=.21*side*up;
            p.tail.side-=.27*side*hit;
            p.tail.curlSide-=.43*side*back;
            p.chest.z+=4*hit;
        },.212),
        landing:[-143,.585,.803,42],
        wind:whirl(-4,5),
        spinFall(p,t,spin,flat,rise) {
            fan(p,.79*spin+.69*rise);
            p.earR.pitch+=.43*flat*sin(5*t);
            p.earL.pitch-=.43*flat*sin(5*t);
            p.tail.wave+=.25*flat;
            p.head.roll-=.14*flat;
            p.head.y+=4*rise;
        },
        purr360(p,t,joy) {
            pivot(p,t,-5,4,.105,.912);
            flag(p,t,.045+.053*cos(t*2),.33+.11*cos(t*2-.2),-.34,-.41);
            glide(p,2*t,joy);
            p.head.yaw-=.56*joy;
            p.tail.wave+=.37*joy;
            p.tail.phase=TAU*3*t;
            fan(p,joy*swell(3*t));
            lift(p,4*joy*swell(t));
        },
        stretch(p,t,h) {
            glide(p,t,1);
            fan(p,swell(t)*.85);
            p.pelvis.y-=8;
            p.chest.y+=3;
            p.head.z+=6*h;
            p.tail.wave+=.21;
        },
        meow(p,t,f) {
            const peep=swell(2*t);
            call(p,f,.58+.44*peep,4,-.19);
            fan(p,1.05*f*swell(2*t-.14));
            p.head.roll+=.24*f*sin(t);
            p.eyes.happy=f;
            p.tail.curlSide+=.36*f*sin(t-.24);
        },
        roll(p,t,over) {
            fan(p,-.77*over);
            p.earR.pitch+=.47*sin(t);
            p.head.roll=.22*sin(t);
            p.tail.wave=.13+.31*over;
            p.root.pitch-=.32*sin(t);
            lift(p,5*over);
        }
    });

    // Frogs sit on their haunches. A double gulp inflates the throat;
    // the hands brake a leap before the hind feet tuck underneath.
    function gulp(p,w) {
        p.chest.y+=4*w;
        p.chest.z+=3*w;
        p.head.y+=5*w;
        p.head.pitch-=.32*w;
        p.pelvis.y-=2*w;
    }
    pet('frog',{
        breath:[.86,.46,.041],
        idle(p,t) {
            const breath=bump(t,.229,.135)+.42*bump(t,.402,.12);
            gulp(p,.312*breath);
            const bug=bump(t,.662,.216);
            p.eyes.lookX-=.274*bump(t,.569,.129);
            look(p,-.136*bug,0,-.065*bug);
        },
        walk(p,t) {
            const alternate=sin(t);
            p.head.roll+=.13*alternate;
            p.chest.x+=2.4*alternate;
            p.legFL.x+=2*alternate;
            p.legFR.x+=2*alternate;
            p.head.yaw+=.16*sin(t-.11);
        },
        run(p,t) {
            const leap=bump(t,.46,.254), brace=bump(t,.77,.149);
            p.chest.z+=6*leap;
            p.head.z+=6*leap;
            p.legBL.x+=5*leap;
            p.legBR.x-=5*leap;
            p.head.pitch+=.18*brace;
            p.chest.y-=4*brace;
            p.eyes.open*=1-.76*brace;
        },
        sit(p,t) {
            p.legFL.x=13;
            p.legFR.x=-13;
            p.legBL.x=21;
            p.legBR.x=-21;
            gulp(p,.394*bump(t,.257,.158));
            const stare=bump(t,.613,.235);
            bow(p,2.18*stare,2.29*stare);
            p.eyes.lookY=-.32*stare;
        },
        loading(p,t) {
            const pulse=bump(t,.18,.138)+bump(t,.39,.127)+.76*bump(t,.798,.152);
            gulp(p,pulse);
            p.eyes.lookX=.86*sin(2*t);
            lean(p,-4*sin(t),.17*sin(t));
            p.legFR.y+=8*bump(t,.61,.127);
        },
        lieDown:settle(.43,.57,.78,(p,t)=>{
            const sink=bump(t,.633,.248);
            p.root.squash-=.042*sink;
            p.legBL.x+=3*sink;
            p.legBR.x-=3*sink;
            p.legFL.x+=1.8*sink;
            p.legFR.x-=1.8*sink;
            p.head.yaw-=.093*sink;
        }),
        sleep(p,t) {
            p.head.yaw=.06;
            p.head.roll=0;
            p.head.x=0;
            p.head.z=18;
            p.pelvis.x=0;
            p.pelvis.z=-9;
            p.chest.x=0;
            pair(p,1,16,0,16,.2);
            p.legBL.x=20;
            p.legBR.x=-20;
            gulp(p,.42*swell(t));
        },
        wake:settle(.56,.48,.39,(p,t)=>{
            gulp(p,bump(t,.33,.165));
            p.eyes.open*=1-.92*bump(t,.55,.08);
            const spring=bump(t,.756,.155);
            lift(p,9*spring);
            p.legBL.z-=9*spring;
            p.legBR.z-=9*spring;
            p.root.squash+=.13*spring-.09*bump(t,.91,.087);
        }),
        tap:strike(20,26,25,(p,t,s,up,hit,back)=>{
            p.pelvis.y+=7*up;
            p.chest.y-=6*up;
            p.head.z+=8*hit;
            p.mouth.open=.6*hit;
            p.legBL.z-=9*hit;
            p.legBR.z-=9*hit;
            if (!s) lift(p,6*up);
            gulp(p,.74*back);
        },.19),
        landing:[155,.575,.788,33],
        wind(p,t,w) {
            const a=hop(p,t,.051,.226,.5,12)+hop(p,t,.243,.419,.5,16);
            p.legBL.z-=11*a;
            p.legBR.z-=11*a;
            p.head.pitch+=.17*a;
            p.root.squash+=.11*a-.1*w*(1-a);
        },
        spinFall(p,t,spin,flat,rise) {
            p.chest.y+=3*spin;
            p.head.roll+=.16*flat*sin(t*6);
            p.mouth.open=.59*flat;
            p.root.squash-=.067*flat;
            gulp(p,rise);
        },
        purr360(p,t,joy) {
            const leap=hop(p,t,.105,.354,.25,10)+hop(p,t,.4,.69,.5,22)+hop(p,t,.714,.899,.25,8);
            p.legBL.z-=14*leap;
            p.legBR.z-=14*leap;
            p.head.pitch-=.21*leap;
            p.root.squash+=.11*leap-.1*joy*(1-leap);
            p.mouth.open=.67*joy;
        },
        stretch(p,t,h) {
            const push=swell(t*2);
            p.pelvis.y-=9;
            p.chest.y+=3;
            gulp(p,push);
            p.head.z+=4*swell(t)-2*h;
            p.legBL.x+=7;
            p.legBR.x-=7;
        },
        meow(p,t,f) {
            const croak=f*(.4+.6*swell(2.73*t));
            gulp(p,1.45*croak);
            p.mouth.open=croak;
            p.root.squash+=.066*croak;
            p.eyes.open*=1-.64*croak;
        },
        roll(p,t,over) {
            p.root.pitch-=.54*sin(t);
            lift(p,8*over);
            p.mouth.open=.63*over;
            p.root.squash-=.12*swell(2*t);
            p.head.pitch-=.29*over;
        }
    });

    // The duck preens under one wing. During a dash the wings beat
    // twice per stride, independently of the alternating webbed feet.
    function flap(p,t,w) {
        const y=swell(t)*w;
        for (const s of [-1,1]) {
            const wing=s>0 ? p.legFL : p.legFR;
            wing.y+=18*y;
            wing.x+=s*(12*w+5*y);
            wing.z-=6*y;
        }
    }
    pet('duck',{
        breath:[.93,.57,.033],
        idle(p,t) {
            // A single preening stroke after the bill and wing have settled.
            const bob=bump(t,.203,.137);
            bow(p,1.72*bob,1.34*bob);
            const wing=win(t,.352,.913,.231), peck=bump(t,.653,.116);
            p.head.yaw+=.741*wing;
            p.head.pitch+=.251*wing+.193*peck;
            p.head.y-=3.1*wing+1.65*peck;
            p.eyes.open*=1-.962*peck;
            p.legFL.z+=18*wing;
            p.legFL.y+=11.5*wing;
        },
        walk(p,t) {
            p.root.squash=1-.044*swell(2*t);
            p.head.z+=4*sin(2*t-.13);
            p.head.y=51+3*swell(2*t-.13);
            p.head.pitch+=.1*sin(2*t);
            p.pelvis.roll+=.14*sin(t);
            p.chest.roll-=.13*sin(t);
        },
        run(p,t) {
            p.head.z+=6;
            p.head.y=47+4*swell(2*t);
            p.chest.z=10;
            p.head.pitch-=.16;
            p.legFL.y+=6*swell(t*2-.25);
            p.legFR.y+=6*swell(t*2-.32);
            p.mouth.open=.67*swell(t*2);
        },
        sit(p,t) {
            const cozy=bump(t,.392,.296);
            p.head.roll-=.139*cozy;
            p.legFR.y+=3.58*cozy;
            p.legFR.z+=5.34*cozy;
            p.head.yaw-=.191*cozy;
        },
        loading(p,t) {
            const foot=bump(t,.245,.189), other=bump(t,.705,.22);
            lean(p,4*(other-foot),.23*(other-foot));
            p.legBL.y+=11*foot;
            p.legBR.y+=11*other;
            p.legFL.x+=11*other;
            p.legFR.x-=11*foot;
            p.head.pitch-=.16*(foot+other);
        },
        lieDown:settle(.495,.655,.724,(p,t)=>{
            const nest=bump(t,.631,.257);
            p.legFL.y+=4.42*nest;
            p.legFL.z+=6.19*nest;
            p.head.pitch+=.128*nest;
            p.head.yaw+=.21*nest;
            p.eyes.open*=1-.36*nest;
        }),
        sleep(p,t) {
            p.head.yaw=1.29;
            p.head.pitch=.22;
            p.head.roll=.24;
            p.head.x=5;
            p.head.z=14;
            p.pelvis.x=0;
            p.legFL.y+=7+2*swell(t);
            p.legFL.z+=13;
            p.legFR.x-=3;
        },
        wake:settle(.48,.428,.302,(p,t)=>{
            p.head.yaw+=.31*bump(t,.211,.133);
            p.head.pitch-=.27*bump(t,.39,.14);
            const flutter=win(t,.43,.873,.117);
            flap(p,5*t,flutter);
            lift(p,4*bump(t,.644,.133));
            p.mouth.open=.76*bump(t,.75,.134);
        }),
        tap:strike(34,40,21,(p,t,s,up,hit,back)=>{
            if (s) {
                const wing=s>0 ? p.legFR : p.legFL;
                wing.x-=s*13*up;
                wing.y+=10*up;
            }
            p.head.pitch+=.26*hit;
            p.head.z+=4*hit;
            p.mouth.open=.69*back;
            p.legBL.y+=4*up;
            p.legBR.y+=4*up;
        },.208),
        landing:[147,.567,.807,35],
        wind:whirl(5,9,1,true),
        spinFall(p,t,spin,flat,rise) {
            flap(p,t*7,spin);
            p.head.roll+=.17*flat;
            p.mouth.open=.72*flat;
            p.head.pitch+=.31*rise;
            p.legFR.y+=12*rise;
        },
        purr360(p,t,joy) {
            const step=pivot(p,t,6,9,.11,.87,true);
            flap(p,step*.72,joy);
            flag(p,t,.84+.29*cos(step*.72),0,-.79*sin(step-.17),0);
            lift(p,5*joy*swell(3*t));
            p.head.pitch-=.25*joy;
            p.head.roll+=.21*joy*sin(step);
            p.mouth.open=.79*joy;
        },
        stretch(p,t,h) {
            bow(p,6*swell(2*t),6*swell(t));
            p.pelvis.y-=7;
            p.chest.y+=4;
            p.head.roll+=.24*sin(t);
            p.head.pitch+=.23*swell(2*t)-.23*h;
        },
        meow(p,t,f) {
            const quack=swell(3*t);
            call(p,f,.19+.94*quack,6,-.32,6);
            flap(p,3*t-.21,.52*f);
            p.eyes.happy=f*quack*.81;
        },
        roll(p,t,over) {
            p.root.pitch+=.37*sin(t-.15);
            p.head.roll+=.24*sin(t);
            p.head.z-=6*over;
            p.mouth.open=.48*over;
            lift(p,4*swell(t-.19));
        }
    });

    // The hermit crab disappears behind its larger claw before ducking
    // into the shell. The eye stalks emerge before either pincer moves.
    function shelter(p,w) {
        bow(p,8*w,-7*w);
        p.head.pitch+=.24*w;
        paw(p,1,w,14,18,26,.9);
        paw(p,-1,w,19,13,23,.82);
        ears(p,.37*w,-.18*w);
    }
    pet('hermitCrab',{
        breath:[1.03,.62,.032],
        idle(p,t) {
            const peek=bump(t,.247,.155);
            p.earL.pitch-=.204*peek;
            p.earR.splay+=.149*bump(t,.388,.141);
            lean(p,-1.37*peek,.065*peek);
            p.legFR.z+=2.85*bump(t,.696,.204);
        },
        walk(p,t) {
            const side=sin(2*t);
            p.head.y=51+2*cos(2*t-.12);
            p.chest.x=3*side;
            p.pelvis.x=2*sin(2*t-.14);
            p.pelvis.roll=.14*sin(2*t-.24);
            p.head.roll-=.15*side;
            p.legFL.z+=3*side;
            p.earL.pitch+=.35*cos(2*t-.23);
        },
        run(p,t) {
            const side=cos(2*t);
            p.pelvis.x=4*sin(2*t-.187);
            p.chest.x=4.5*sin(2*t);
            p.head.x=5*sin(2*t+.16);
            p.head.y=47+3*swell(2*t);
            p.head.yaw-=.28;
            p.earL.pitch-=.41*side;
            p.earR.pitch+=.33*side;
            p.legFL.y+=6*swell(2*t-.25);
            p.legFR.y+=4*swell(2*t+.25);
        },
        sit(p,t) {
            const shy=bump(t,.296,.201);
            p.head.z-=1.74*shy;
            p.head.pitch+=.085*shy;
            p.legFL.x-=3.83*shy;
            p.legFR.x+=3.83*shy;
            p.earL.splay+=.19*bump(t,.379,.141);
            shelter(p,.749*bump(t,.663,.223));
        },
        loading(p,t) {
            const drift=sin(t);
            p.earL.pitch+=.55*sin(2*t);
            p.earR.pitch+=.55*sin(2*t-.23);
            look(p,.36*drift,-.17);
            p.legFL.y+=11*swell(2*t);
            p.legFR.y+=7*swell(2*t+.5);
        },
        lieDown:settle(.49,.567,.674,(p,t)=>{
            const hide=bump(t,.617,.296);
            shelter(p,.45*hide);
            p.eyes.open*=1-ss(.449,.683,t);
            p.pelvis.roll+=.078*hide;
            p.legBL.z+=2.57*bump(t,.53,.18);
        }),
        sleep(p,t) {
            p.head.yaw=.14;
            p.head.z=15;
            p.head.roll=.04;
            pair(p,1,17,5,22,.92);
            p.earL.splay-=.24;
            p.earR.splay-=.24;
            p.earL.pitch+=.37*bump(t,.68,.147);
            p.pelvis.y+=2*swell(t);
        },
        wake:settle(.68,.51,.32,(p,t)=>{
            const emerge=bump(t,.317,.19);
            p.earL.pitch-=.72*emerge;
            p.earR.splay+=.49*bump(t,.39,.17);
            p.head.y+=6*emerge;
            paw(p,1,bump(t,.631,.2),31,22,25,.34);
            paw(p,-1,bump(t,.788,.176),30,17,24,.33);
        }),
        tap:strike(32,24,29,(p,t,s,up,hit,back)=>{
            if (s) paw(p,-s,up,21,13,27,.71);
            p.earL.splay+=.61*up-.26*hit;
            p.earR.splay+=.44*up-.23*hit;
            p.pelvis.roll-=.12*(s || 1)*up;
            p.chest.z+=5*hit;
            p.head.z-=3*back;
            if (!s) p.legFR.y-=6*up;
        }),
        landing:[-157,.58,.818,30],
        wind:whirl(-5,4,1,true),
        spinFall(p,t,spin,flat,rise) {
            shelter(p,.71*spin);
            p.head.roll-=.23*flat;
            p.earL.pitch+=.47*flat*sin(5*t);
            p.earR.splay-=.41*flat;
            p.head.y+=7*rise;
            p.legFL.y+=8*rise;
        },
        purr360(p,t,joy) {
            const beat=pivot(p,t,6,5,.106,.869,true);
            const clap=swell(beat);
            paw(p,1,joy,28,17+8*clap,25+6*clap);
            paw(p,-1,joy,26,19-6*clap,31-6*clap);
            p.earL.splay+=.49*joy*clap;
            p.earR.splay+=.43*joy*(1-clap);
            p.pelvis.x+=3*joy*sin(beat-.15);
            p.head.roll+=.19*joy*sin(beat);
        },
        stretch(p,t,h) {
            const pull=swell(t*2);
            p.chest.z+=5*pull;
            p.pelvis.z-=4*pull;
            p.head.pitch-=.19*pull;
            p.earL.splay+=.46*pull;
            p.earR.splay+=.39*pull;
            p.pelvis.x-=3*sin(t);
            p.head.y+=6*h;
        },
        meow(p,t,f) {
            const pip=swell(2.32*t);
            call(p,f,.62+.45*pip,6,-.19,4);
            p.earL.splay+=.52*f*pip;
            p.earR.pitch-=.49*f*pip;
            p.legFL.y+=10*f*pip;
            p.legFR.y+=6*f*swell(2.32*t-.17);
        },
        roll(p,t,over) {
            p.root.pitch+=.47*sin(t-.174);
            p.head.z-=9*over;
            p.head.y-=4*over;
            ears(p,.59*over,-.17*over);
            p.eyes.open*=1-over;
        }
    });

    // Eight independent contacts are projected by Appearance. The two
    // front legs double as feelers, while the abdomen balances each reach.
    function feel(p,side,w) {
        paw(p,side,w,21,31,31,.37);
        p.head.yaw+=side*.57*w;
        p.head.roll-=side*.19*w;
        p.chest.y+=4*w;
        p.pelvis.y-=6*w;
        p.eyes.lookX+=side*.54*w;
    }
    pet('spider',{
        breath:[1.95,.56,.043],
        idle(p,t) {
            feel(p,1,.274*bump(t,.246,.165));
            feel(p,-1,.213*bump(t,.636,.18));
            p.pelvis.y+=1.11*swell(t);
        },
        walk(p,t) {
            p.tail.phase=TAU*t;
            p.tail.wave=.77;
            p.head.roll+=.17*sin(t);
            p.chest.x+=3*sin(t);
            p.pelvis.x-=3*sin(t);
            p.pelvis.y+=4*swell(2*t);
        },
        run(p,t) {
            p.tail.phase=TAU*2*t;
            p.tail.wave=1;
            p.head.yaw+=.23*sin(t);
            p.chest.y=24+3*swell(4*t);
            p.legFL.y+=7*swell(2*t);
            p.legFR.y+=7*swell(2*t+.5);
            p.pelvis.y+=5;
        },
        sit(p,t) {
            const test=bump(t,.277,.174);
            paw(p,1,test,13,6,22,.61);
            p.head.yaw+=.116*test;
            const tuck=bump(t,.611,.214);
            pair(p,tuck,16,8.41,23,.68);
            p.head.roll-=.123*tuck;
        },
        loading(p,t) {
            feel(p,1,win(t,.05,.46,.106));
            feel(p,-1,win(t,.541,.937,.126));
            p.eyes.lookY=.77*cos(3*t);
            p.pelvis.y+=5*swell(3*t);
        },
        lieDown:settle(.653,.53,.746,(p,t)=>{
            const huddle=bump(t,.619,.278);
            pair(p,huddle,6,4.3,15,.96);
            p.chest.y-=1.92*huddle;
            p.head.roll-=.106*bump(t,.67,.237);
        }),
        sleep(p,t) {
            p.head.yaw=.12;
            p.head.roll=.14;
            p.pelvis.y+=4*swell(t);
            p.legFR.y+=11*bump(t,.536,.15);
            p.legFL.y+=8*bump(t,.662,.108);
        },
        wake:settle(.61,.519,.334,(p,t)=>{
            feel(p,-1,bump(t,.33,.174));
            feel(p,1,bump(t,.53,.184));
            const spring=bump(t,.74,.152);
            lift(p,14*spring);
            p.pelvis.y+=7*spring;
        }),
        tap:strike(26,31,26,(p,t,s,up,hit,back)=>{
            p.chest.y+=7*up-5*hit;
            p.pelvis.y+=7*hit;
            p.head.yaw+=.44*(s || 1)*up;
            if (!s) {
                p.legFR.y-=13*up;
                p.legFL.y+=11*back;
            }
        },.203),
        landing:[-166,.562,.774,24],
        wind(p,t,w) {
            p.root.yaw=-TAU*ss(.046,.435,t);
            p.tail.wave=w;
            p.tail.phase=TAU*6*t;
            p.pelvis.y+=9*w;
        },
        spinFall(p,t,spin,flat,rise) {
            p.head.roll-=.13*flat;
            p.legFL.y+=32*flat*swell(7*t);
            p.legFR.y+=32*flat*swell(7*t+.5);
            p.pelvis.y+=8*rise;
        },
        purr360(p,t,joy) {
            p.root.yaw=TAU*ss(.147,.83,t);
            p.tail.wave=joy;
            p.tail.phase=TAU*4*t;
            const wave=sin(5*t);
            paw(p,1,joy,25,25+9*wave,27);
            paw(p,-1,joy,25,25-9*wave,27);
            lift(p,8*joy*swell(t*3));
        },
        stretch(p,t,h) {
            p.chest.y+=6*swell(2*t);
            p.pelvis.y+=8*swell(t);
            p.head.roll+=.36*sin(t);
            p.legFL.x+=7;
            p.legFR.x-=7;
            p.head.pitch-=.26*h;
        },
        meow(p,t,f) {
            const pip=swell(t*3);
            call(p,f,.42+.74*pip,9,-.16);
            p.legFL.y+=28*pip*f;
            p.legFR.y+=26*swell(t*3-.14)*f;
            p.pelvis.y+=8*f*(1-pip);
            p.eyes.happy=.81*f;
        },
        roll(p,t,over) {
            p.root.pitch-=.4*sin(t);
            p.pelvis.y-=6*over;
            p.legFL.y+=11*sin(t);
            p.legFR.y-=11*sin(t);
            p.eyes.open*=1-.92*over;
            lift(p,7*over);
        }
    });
}
