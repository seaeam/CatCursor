'use strict';

function dogMoves({pet,gait,settle,strike,pivot,hop,barrel,whirl,call,look,lean,bow,paw,pair,ears,lift,wag,flag,
    sin,cos,swell,win,bump,ss}) {
    // The base of a wag travels through the hips, then out to the tip.
    // A planted paw stays planted even at the widest part of the swing.
    function wiggle(p,t,amount,weight=1) {
        const hip=amount*weight*sin(t);
        p.pelvis.x+=hip;
        p.pelvis.roll-=.039*hip;
        p.chest.x-=.45*hip;
        wag(p,t-.068,.16*amount*weight,.135);
    }
    function pant(p,t,w) {
        const puff=swell(t);
        p.mouth.open=Math.max(p.mouth.open,w*(.58+.34*puff));
        p.chest.y+=.91*puff*w;
        p.head.pitch+=.048*w*sin(t-.12);
    }
    function play(p,w) {
        bow(p,17*w,4*w);
        p.pelvis.y+=5*w;
        p.head.pitch-=.19*w;
        p.legFL.z+=11*w;
        p.legFR.z+=9*w;
        p.tail.lift+=.33*w;
    }
    function sniff(p,w,turn) {
        bow(p,11*w,6*w);
        look(p,turn*w,.29*w,.08*turn*w);
        p.earL.pitch+=.3*w;
        p.earR.pitch+=.24*w;
    }
    // The brown pup hints at a play bow before resting. Save the full
    // invitation for an actual click and the happy turn.
    pet('dog',{
        breath:[1.13,.48,.038],
        tail:{rest:[-.416,.68,.538,.324],seat:[1.34,-.61],focus:[.49,.49],call:[.56,.72]},
        idle(p,t) {
            const ask=bump(t,.297,.215);
            play(p,.181*ask);
            wiggle(p,2*t,.91,.43+.57*ask);
            p.earR.splay+=.16*bump(t,.208,.095);
            p.head.roll+=.123*bump(t,.53,.19);
        },
        walk:gait(41,.58,[0,.5,.225,.725],12,9,(p,t)=>{
            const pass=sin(t-.125);
            p.chest.roll+=.14*pass;
            p.head.x+=2.6*pass;
            p.head.y+=2.4*swell(2*t-.25);
            p.earL.splay+=.25*pass;
            p.earR.splay-=.25*pass;
            pant(p,2*t,.66*swell(t-.125));
        }),
        run:gait(91,.265,[0,.09,.48,.39],15,13,(p,t)=>{
            const leap=bump(t,.755,.195);
            lift(p,5*leap);
            bow(p,-3*leap,3*leap);
            p.tail.lift-=.33;
            wiggle(p,t,2.2);
            p.earL.splay+=.34*sin(t-.11);
            p.earR.splay+=.39*sin(t-.16);
            pant(p,2*t,1);
        }),
        sit(p,t) {
            const tilt=bump(t,.264,.182);
            p.head.roll-=.132*tilt;
            p.earL.splay+=.12*bump(t,.312,.127);
            const give=bump(t,.617,.221);
            paw(p,-1,give,12,13,28,.43);
            lean(p,2*give,-.11*give);
            wag(p,2*t,.082);
        },
        loading(p,t) {
            const cock=win(t,.045,.45,.12)-win(t,.5,.97,.15);
            lean(p,6*cock,.42*cock);
            look(p,-.12*cock,-.17);
            p.earL.splay+=.4*ss(0,1,cock);
            p.earR.splay+=.4*ss(0,1,-cock);
            wiggle(p,4*t,1.8);
        },
        lieDown:settle(.61,.52,.78,(p,t)=>{
            const reach=bump(t,.525,.245);
            p.legFL.z+=4.2*reach;
            p.legFR.z+=5.4*bump(t,.608,.242);
            sniff(p,.21*reach,.14);
            p.tail.curlSide+=.21*bump(t,.638,.272);
        }),
        sleep(p,t) {
            p.head.yaw=.1;
            p.head.roll=-.13;
            pair(p,1,11,0,31,.12);
            p.legFL.z+=4*bump(t,.44,.14);
            p.tail.curlSide+=.53*win(t,.41,.86,.14)*sin(t*5);
            p.earR.splay+=.3*bump(t,.48,.11);
        },
        wake:settle(.33,.49,.24,(p,t)=>{
            const stretch=bump(t,.56,.239);
            play(p,stretch);
            wiggle(p,7*t,3.4,win(t,.31,.97,.16));
            p.mouth.open=.74*stretch;
            paw(p,1,bump(t,.79,.153),15,17,29,.4);
            p.head.roll-=.23*bump(t,.83,.128);
        }),
        tap:strike(27,43,26,(p,t,s,up,hit,back)=>{
            // Bounce straight into a play bow. Keep the lead paw out on
            // the floor while the ears and the raised rump catch up.
            const hand=s || 1, invite=bump(t,.713,.275);
            paw(p,hand,invite,12,0,35,.08);
            if(!s) paw(p,-1,invite,12,0,31,.08);
            bow(p,9*invite,3*invite);
            p.pelvis.y+=6*invite;
            p.head.pitch-=.25*invite;
            p.head.roll+=hand*(.26*back-.19*up);
            p.mouth.open=.74*win(t,.27,.945,.16);
            p.earL.splay+=.41*hit;
            p.earR.splay+=.48*bump(t,.55,.21);
            p.tail.side+=.61*(up-back);
            p.tail.lift+=.54*invite;
        }),
        landing:[146,.57,.765,41],
        wind:whirl(4,10,2),
        spinFall(p,t,spin,flat,rise) {
            p.earL.splay+=.55*spin;
            p.earR.splay+=.47*spin;
            p.legFL.z+=6*flat;
            p.legBR.z-=6*flat;
            p.mouth.open=.86*flat;
            p.head.roll+=.28*rise;
            p.tail.side+=.55*rise;
        },
        purr360(p,t,joy) {
            const steps=pivot(p,t,5,12,.15,.85);
            play(p,bump(t,.108,.107));
            flag(p,t,.51+.095*cos(7*t),.47+.17*sin(7*t-.15),.31,.29);
            wiggle(p,7*t,3.14,joy);
            pant(p,7*t,joy);
            ears(p,.21*joy,.48*joy*swell(steps));
            paw(p,1,bump(t,.86,.13),16,21,30);
        },
        stretch(p,t,h) {
            wiggle(p,5*t,3.8);
            p.head.pitch-=.22*swell(t);
            bow(p,-2*h,3*swell(t));
            p.earR.splay+=.52*swell(2*t);
            pant(p,6*t,.99);
        },
        meow(p,t,f) {
            const bark=swell(2.8*t);
            call(p,f,.28+.88*bark,6,-.29,6);
            p.pelvis.y-=2*f*bark;
            ears(p,.26*f,.61*f*swell(2.8*t-.23));
            p.eyes.happy=.82*f*bark;
            wiggle(p,2.1*t,2.5,f);
        },
        roll(p,t,over) {
            p.root.pitch-=.29*sin(t);
            p.earL.pitch-=.47*swell(t-.16);
            p.earR.pitch-=.54*swell(t-.25);
            p.tail.curlSide+=.69*sin(t);
            p.mouth.open=.51*over;
        }
    });

    // Pug. A short, wheezy huff travels up through a broad chest. The
    // tightly curled tail bobs as one unit and never becomes a long whip.
    function huff(p,w) {
        p.chest.y+=4*w;
        p.pelvis.y-=2*w;
        p.head.y+=3*w;
        p.head.pitch-=.29*w;
        p.mouth.open=Math.max(p.mouth.open,.77*w);
        p.eyes.open*=1-.64*w;
        p.tail.side+=.28*w;
        p.earL.pitch+=.4*w;
        p.earR.pitch+=.4*w;
    }
    // The root descends to the floor as the hindquarters sit. Open the
    // little ring just enough to curl alongside the hip, not inside it.
    function seatedCurl(p,t) {
        p.tail.ground=1;
        p.tail.lift=-.24;
        p.tail.side=.51+.065*sin(t);
        p.tail.curlUp=3.43+.062*sin(t-.12);
        p.tail.curlSide=.58;
    }
    pet('pug',{
        breath:[1.69,.57,.052],
        idle(p,t) {
            const breath=bump(t,.22,.133)+.45*bump(t,.357,.109);
            huff(p,.282*breath);
            p.tail.side+=.115*sin(t);
            p.head.roll-=.082*bump(t,.576,.216);
        },
        walk:gait(31,.71,[.07,.57,.18,.68],7,6,(p,t)=>{
            const pass=sin(t-.125);
            p.pelvis.x+=2.4*pass;
            p.chest.x+=2*pass;
            p.head.roll-=.14*pass;
            p.tail.lift+=.31*swell(2*t-.25);
        }),
        run:gait(62,.39,[.03,.45,.54,.01],8,7,(p,t)=>{
            const weight=swell(t*2-.16);
            p.pelvis.y=26+4*weight;
            p.chest.y=27+5*weight;
            p.head.y=46+5*swell(t*2-.31);
            p.head.roll=.16*sin(t);
            p.pelvis.z=-16;
            p.chest.z=13;
            p.tail.lift+=.33*weight;
            pant(p,2*t,.91);
        }),
        sit(p,t) {
            const turn=bump(t,.292,.197)-.56*bump(t,.716,.232);
            seatedCurl(p,t);
            lean(p,-1.65*turn,.152*turn);
            p.legFL.x=12;
            p.legFR.x=-12;
            p.legBL.z+=5;
            p.legBR.z+=5;
            p.mouth.open=.172*bump(t,.561,.179);
        },
        loading(p,t) {
            const test=bump(t,.24,.14)+bump(t,.68,.14);
            seatedCurl(p,t);
            huff(p,test);
            p.head.yaw-=.52*win(t,.32,.72,.13);
            p.legFR.y+=7*bump(t,.43,.091);
        },
        lieDown:settle(.465,.554,.695,(p,t)=>{
            const sink=bump(t,.651,.21);
            p.root.squash-=.047*sink;
            p.legFL.x+=2*sink;
            p.legFR.x-=2*sink;
            p.head.pitch+=.113*bump(t,.76,.187);
            p.tail.lift+=.21*sink;
        }),
        sleep(p,t) {
            p.head.yaw=-.05;
            p.head.roll=0;
            p.head.pitch+=.1*sin(t);
            p.head.y+=2.7*swell(t);
            p.chest.y+=2*swell(t);
            p.mouth.open=.37*swell(2*t);
            p.tail.lift+=.37*bump(t,.57,.16);
            pair(p,1,15,0,24,.31);
        },
        wake:settle(.75,.46,.37,(p,t)=>{
            const sniff=bump(t,.39,.14)+bump(t,.62,.128);
            huff(p,sniff);
            p.legFL.x+=4*sniff;
            p.legFR.x-=4*sniff;
            lean(p,4*bump(t,.79,.164),-.31*bump(t,.81,.135));
        }),
        tap:strike(26,37,21,(p,t,s,up,hit,back)=>{
            p.pelvis.y-=4*up;
            bow(p,6*hit,3*up);
            p.root.squash-=.13*hit;
            p.tail.lift+=.46*hit;
            huff(p,.84*back);
        },.19),
        landing:[-155,.559,.812,26],
        wind:whirl(-4,7),
        spinFall(p,t,spin,flat,rise) {
            p.head.y+=4*spin;
            p.root.roll-=.12*flat;
            p.legBL.x-=6*flat;
            p.legBR.x+=6*flat;
            p.tail.lift+=.47*flat;
            huff(p,rise);
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,-5,6);
            const rock=joy*sin(n);
            p.pelvis.x+=4*rock;
            lean(p,3*rock,-.21*rock);
            // Rock the whole ring, leaving the curled tip on the rump.
            flag(p,t,.17+.14*swell(n*2),4.18+.26*cos(n),-.21+.49*rock,.45*sin(n-.15));
            pant(p,6*t,joy);
            huff(p,bump(t,.87,.122));
        },
        stretch(p,t) {
            p.pelvis.y-=6;
            p.chest.y+=5;
            p.head.roll-=.27*sin(t);
            p.tail.side+=.45*sin(3*t);
            pant(p,5*t,.95);
        },
        meow(p,t,f) {
            const arf=swell(t*2.34);
            huff(p,f*arf);
            call(p,f,.41+.67*arf,2,-.08,2);
            p.root.squash-=.06*f*arf;
            p.head.roll+=.16*f;
        },
        roll(p,t,over) {
            barrel(p,t,13,.42);
            p.root.squash-=.07*over;
            p.tail.lift=.24+.29*over;
            p.tail.curlUp=3.7;
            p.tail.side+=.46*sin(t);
            // Small folded ears slide along the cheeks as the face rolls
            // onto the floor. The nose-over-tail ear pose pulls them back.
            p.earL.pitch=p.earR.pitch=-.14;
            p.earL.splay=p.earR.splay=-.66;
            p.legFL.x+=4*over;
            p.legFR.x-=4*over;
            p.legBL.x+=4*over;
            p.legBR.x-=4*over;
            p.legFL.y-=3*over;
            p.legBR.y-=4*over;
            p.eyes.open*=1-over;
        }
    });

    // The dachshund tracks low. Its nose leads a turn by a body length,
    // then the long ears swing past the cheek and settle.
    function trail(p,t,w) {
        const search=sin(t);
        sniff(p,w*(.87+.13*sin(3*t)),.48*search);
        p.head.x+=6*search*w;
        p.chest.x+=2*sin(t-.11)*w;
        p.earL.splay+=.41*swell(t-.23)*w;
        p.earR.splay+=.41*swell(t+.27)*w;
        p.tail.side-=.47*sin(t-.24)*w;
    }
    pet('dachshund',{
        breath:[.91,.61,.044],
        tail:{rest:[-.62,.574,.453,.317],seat:[1.43,-.76],focus:[.32,.41],call:[.49,.54]},
        idle(p,t) {
            const scent=win(t,.084,.609,.187);
            trail(p,1.18*t,.3*scent);
            p.head.pitch+=.051*bump(t,.251,.074);
            p.earL.pitch+=.14*bump(t,.473,.136);
            p.tail.curlUp+=.17*bump(t,.642,.17);
        },
        walk:gait(27,.63,[0,.5,.33,.83],5.2,4.6,(p,t)=>{
            const pass=t-.125;
            trail(p,pass,.79*swell(pass));
            p.pelvis.x-=2.4*sin(pass);
            p.head.roll-=.11*sin(pass);
            p.earR.pitch+=.34*sin(2*pass);
        }),
        run:gait(55,.31,[0,.06,.51,.43],7,6,(p,t)=>{
            const bend=cos(t-.3);
            p.chest.z=14+2*bend;
            p.pelvis.z=-16-3*bend;
            p.head.z=29+4*bend;
            p.head.y=47+3*cos(t-.38);
            p.head.pitch=.18-.19*bend;
            ears(p,.28,.49*swell(t-.31));
            p.tail.lift-=.43;
            p.tail.side=.48*sin(t-.16);
        }),
        sit(p,t) {
            const detect=bump(t,.307,.227);
            bow(p,2.3*detect,3.14*detect);
            look(p,-.145*detect,.103*detect,.071*detect);
            p.earR.splay+=.19*bump(t,.388,.168);
            p.tail.curlSide+=.163*sin(t);
        },
        loading(p,t) {
            trail(p,1.5*t,win(t,.022,.977,.23));
            p.legFL.z+=7*swell(t);
            p.legFR.z+=7*swell(t+.16);
            p.tail.curlSide+=.52*sin(3*t);
        },
        lieDown:settle(.641,.473,.649,(p,t)=>{
            const reach=bump(t,.542,.257);
            p.pelvis.z-=3.46*reach;
            p.legFL.z+=4.56*reach;
            p.legFR.z+=5.32*reach;
            p.head.z+=3.18*reach;
            p.earR.splay+=.11*bump(t,.69,.214);
        }),
        sleep(p,t) {
            Object.assign(p.head,{x:0,yaw:.16,roll:.02,z:28});
            p.pelvis.z-=6;
            p.legBL.z=-16;
            p.legBR.z=-17;
            p.legFL.z=27;
            p.legFR.z=29;
            p.tail.side=.64;
            p.tail.curlSide=.51+.23*sin(2*t);
            p.earL.splay+=.32*bump(t,.59,.082);
        },
        wake:settle(.37,.64,.54,(p,t)=>{
            const wriggle=win(t,.18,.87,.17);
            p.pelvis.x+=4*wriggle*sin(3*t);
            p.head.z+=6*wriggle;
            p.tail.lift+=.59*wriggle;
            trail(p,2*t,bump(t,.72,.255));
            p.legFR.z+=9*bump(t,.59,.23);
        }),
        tap:strike(24,32,25,(p,t,s,up,hit,back)=>{
            p.pelvis.y-=4*up;
            p.chest.z+=4*hit;
            p.head.z+=6*hit;
            p.earL.splay+=.61*up;
            p.earR.splay+=.55*bump(t,.31,.19);
            sniff(p,.59*back,.42*(s || -1));
            p.tail.lift-=.148*up;
        },.2),
        landing:[141,.585,.802,44],
        wind:whirl(5,6),
        spinFall(p,t,spin,flat,rise) {
            p.pelvis.z-=4*spin;
            p.earL.splay+=.7*spin;
            p.earR.splay+=.7*spin;
            p.legFL.z+=5*flat;
            p.legBR.z-=8*flat;
            p.head.roll-=.2*flat;
            sniff(p,.68*rise,-.41);
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,-6,6,.115,.83);
            p.head.yaw-=.64*joy;
            bow(p,9*joy,5*joy);
            p.pelvis.x+=5*joy;
            flag(p,t,.45+.092*cos(n),.5-.17*cos(n-.14),-.48,-.28);
            wag(p,6*t,.38*joy,.12);
            ears(p,.1*joy,.42*joy*swell(n));
            p.eyes.happy*=.61+.39*ss(.7,.92,t);
        },
        stretch(p,t,h) {
            const reach=swell(t);
            p.pelvis.y-=6;
            p.chest.z+=4;
            p.pelvis.z-=3*reach;
            bow(p,4*reach-3*h,8*reach);
            p.earL.splay+=.39*sin(t);
            p.earR.splay-=.39*sin(t);
            p.tail.lift-=.75;
        },
        meow(p,t,f) {
            const yip=swell(2.23*t);
            call(p,f,.37+.78*yip,3,-.39,8);
            p.chest.z+=4*f;
            ears(p,.32*f*yip,.55*f*swell(2.23*t-.175));
            p.tail.lift-=.11*f;
        },
        roll(p,t,over) {
            barrel(p,t,18,.29);
            p.head.z-=3*over;
            p.head.pitch+=.28*over;
            ears(p,-.53,-.11);
            p.earR.pitch-=.42*swell(t-.16);
            p.pelvis.y+=3*over;
            p.root.pitch-=.21*sin(t+.18);
        }
    });

    // A retriever greets with its entire back half and a swinging plume.
    // When the head dips to offer a paw the tail is still catching up.
    pet('golden',{
        breath:[1.42,.54,.04],
        tail:{rest:[.006,.27,.19,.1],seat:[1.745,-.43],focus:[.28,.26],call:[.4,.36]},
        idle(p,t) {
            // One broad, quiet sweep. The last wave trails the hips.
            const greet=win(t,.042,.659,.182);
            wiggle(p,2*t,1.42,.37+.63*greet);
            lean(p,-1.6*greet,.087*greet);
            p.earR.splay+=.141*bump(t,.271,.127);
            p.mouth.open=.19*bump(t,.426,.183);
        },
        walk:gait(44,.6,[0,.5,.245,.745],10,8,(p,t)=>{
            const pass=t-.125;
            p.pelvis.x+=2.4*sin(pass);
            p.pelvis.roll-=.12*sin(pass);
            p.tail.curlSide+=.46*sin(pass);
            p.head.roll+=.12*sin(pass);
            ears(p,.25*swell(pass),.25*swell(2*pass));
            pant(p,2*t,.8*swell(pass));
        }),
        run:gait(96,.29,[.085,0,.425,.53],14,12,(p,t)=>{
            const air=bump(t,.36,.156);
            lift(p,5*air);
            p.chest.y+=2*air;
            p.head.y+=4*swell(t+.24);
            p.earL.splay+=.51*swell(t+.09);
            p.earR.splay+=.49*swell(t+.17);
            wag(p,t,.41,.24);
            pant(p,2*t,.96);
        }),
        sit(p,t) {
            const offer=win(t,.363,.885,.211);
            paw(p,-1,offer,19,23+1.2*sin(3*t),32,.24);
            p.head.roll-=.154*offer;
            p.chest.x+=2.85*offer;
            p.head.pitch-=.083*offer;
            p.mouth.open=.347*offer;
            wag(p,2*t,.18*(1-.57*swell(t)));
        },
        loading(p,t) {
            const hope=bump(t,.2,.18)+.68*bump(t,.68,.23);
            bow(p,-7*hope,3*hope);
            p.head.pitch-=.31*hope;
            p.earL.splay+=.26*hope;
            p.legFL.y+=11*hope;
            pant(p,6*t,.79*(1-hope));
            wiggle(p,4*t,2.4);
        },
        lieDown:settle(.5,.66,.79,(p,t)=>{
            const rest=bump(t,.652,.263);
            p.tail.curlSide+=.24*bump(t,.493,.194);
            p.legFR.z+=4.3*rest;
            lean(p,-1.75*rest,.111*rest);
        }),
        sleep(p,t) {
            p.head.roll=.38;
            p.head.yaw=.56;
            p.head.x=-4;
            p.legFR.z=32;
            p.legFR.x=-15;
            p.legBL.z=-21;
            p.tail.side=1.16;
            p.tail.curlSide=1.62+.25*sin(t);
            p.legFR.z+=4*bump(t,.58,.17);
            p.earR.splay+=.29*bump(t,.72,.106);
        },
        wake:settle(.52,.38,.325,(p,t)=>{
            const shake=win(t,.49,.95,.17);
            // Water-shake travels from muzzle to shoulders to plume.
            p.head.roll+=.37*sin(5*t)*shake;
            p.chest.roll+=.24*sin(5*t-.16)*shake;
            p.earL.splay+=.72*swell(5*t-.24)*shake;
            p.earR.splay+=.72*swell(5*t+.26)*shake;
            p.eyes.open*=1-.94*shake;
            wiggle(p,5*t-.32,3.1,shake);
        }),
        tap:strike(33,46,25,(p,t,s,up,hit,back)=>{
            // Offer a shake on the way back up. The muzzle turns towards
            // the returned paw while the weight shifts to the other side.
            const offer=bump(t,.742,.242), hand=s || -1;
            lean(p,-5*hand*offer,-.23*hand*up);
            look(p,.3*hand*offer,-.18*offer,-.26*hand*offer);
            p.chest.y+=6*offer;
            p.head.y+=9*offer;
            p.pelvis.y-=6*offer;
            p.earL.splay+=.44*hit;
            p.earR.splay+=.44*hit;
            p.mouth.open=.79*bump(t,.49,.41);
            wiggle(p,1.26*t,2.6,win(t,.01,.98,.21));
            paw(p,hand,offer,25,30,34,.19);
            if (!s) paw(p,1,back,19,14,26,.5);
        }),
        landing:[-148,.579,.809,36],
        wind:whirl(-4,10),
        spinFall(p,t,spin,flat,rise) {
            p.earL.splay+=.66*spin;
            p.earR.splay+=.66*spin;
            p.tail.curlSide-=.51*flat;
            p.legFL.z+=8*flat;
            p.legBR.x+=8*flat;
            p.mouth.open=.74*(flat+rise);
            wiggle(p,6*t,2.4,rise);
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,6,13,.14,.83);
            flag(p,t,.49+.09*sin(5*t),.34+.12*sin(5*t-.18),.24,.18);
            wiggle(p,5*t,3.65,joy);
            pant(p,7*t,joy);
            p.earL.splay+=.51*joy*swell(n);
            p.earR.splay+=.51*joy*swell(n-.08);
            bow(p,-4*joy,6*joy);
            paw(p,-1,bump(t,.865,.128),23,26,31);
        },
        stretch(p,t,h) {
            wiggle(p,3*t,4.2);
            p.head.roll+=.29*sin(t);
            p.head.z+=5*swell(t);
            p.head.pitch-=.27*swell(t)+.08*h;
            pant(p,5*t,.87);
        },
        meow(p,t,f) {
            call(p,f,.78+.28*sin(1.84*t),7,-.25,5);
            p.eyes.happy=.94*f;
            p.earL.splay+=.64*f*swell(t-.15);
            p.earR.splay+=.49*f*swell(t-.23);
            wiggle(p,1.65*t,3.7,f);
        },
        roll(p,t,over) {
            p.root.roll=.18*sin(t);
            p.head.y+=4*over;
            p.earL.pitch-=.52*over;
            p.earR.pitch-=.68*swell(t-.13);
            p.tail.curlSide+=.91*sin(t-.18);
            p.mouth.open=.51*swell(t);
        }
    });

    // Jack Russell. The knees compress before the tiny vertical hop,
    // then the soft ears keep travelling after the paws touch down.
    function spring(p,t,at,w,height) {
        const air=bump(t,at,w);
        const knees=bump(t,at-w,.56*w)+.75*bump(t,at+w,.68*w);
        lift(p,height*air);
        p.root.squash+=.07*air-.1*knees;
        bow(p,4*knees-3*air);
        ears(p,.39*air,.77*bump(t,at+w*.48,w));
    }
    pet('jackRussell',{
        breath:[1.01,.37,.031],
        tail:{rest:[-.073,.461,.886,.239],seat:[1.12,-.68],focus:[.69,.28],call:[.73,.49]},
        idle(p,t) {
            // The terrier stays planted. A quick ear and tail answer a sound.
            const perk=bump(t,.219,.122);
            p.earL.pitch-=.24*perk;
            p.earR.splay+=.146*bump(t,.286,.093);
            bow(p,-1.68*perk,.84*perk);
            p.head.yaw+=.09*bump(t,.27,.169);
            wag(p,4*t,.158*win(t,.093,.611,.173));
        },
        walk:gait(34,.53,[0,.5,.36,.86],14,8,(p,t)=>{
            const step=swell(t*2-.12);
            p.chest.y+=3*step;
            p.head.y+=4.6*step;
            p.head.roll+=.14*sin(t);
            ears(p,.49*sin(2*t-.18),.36*swell(2*t-.24));
            p.tail.side+=.57*sin(2*t);
        }),
        run:gait(79,.235,[.025,.051,.49,.445],13,12,(p,t)=>{
            // The live gait already adds lift between the two contacts.
            // Spread the stretch over the bound and let the ear tips lag.
            const air=swell(t+.141);
            lift(p,3.2*air);
            p.head.y=47+4.3*air;
            p.root.squash=.972+.054*air;
            ears(p,.41*air,.66*swell(t+.044));
            p.pelvis.y+=3*swell(t+.4);
            p.legBL.z-=3*bump(t,.39,.16);
            p.legBR.z-=3*bump(t,.39,.16);
            p.tail.lift+=.54*sin(t-.11);
            pant(p,t,.87);
        }),
        sit(p,t) {
            const poise=bump(t,.243,.14);
            bow(p,-1.63*poise,-.86*poise);
            p.earL.splay+=.19*poise;
            p.earR.pitch+=.139*bump(t,.322,.116);
            paw(p,1,bump(t,.61,.158),11,5,22,.58);
            p.tail.curlSide+=.17*sin(2*t);
        },
        loading(p,t) {
            const pawing=win(t,.08,.93,.14);
            p.legFL.y+=12*pawing*swell(t*4);
            p.legFR.y+=12*pawing*swell(t*4+.5);
            p.chest.roll+=.16*pawing*sin(t*4);
            look(p,.19*sin(2*t),-.21*pawing,-.34*sin(t));
            ears(p,.34*swell(4*t),.37*pawing);
        },
        lieDown:settle(.565,.485,.709,(p,t)=>{
            const nest=bump(t,.505,.216);
            p.legFL.z+=4.7*nest;
            p.legFR.z+=6*nest;
            p.pelvis.y+=1.6*nest;
            p.earL.splay+=.16*bump(t,.699,.136);
            p.root.squash-=.021*bump(t,.738,.159);
        }),
        sleep(p,t) {
            p.head.yaw=.35;
            p.head.roll=.16;
            p.earL.splay+=.34;
            p.tail.side=.86;
            p.tail.curlSide=.49;
            const chase=win(t,.27,.72,.13);
            p.legFL.z+=5*chase*sin(5*t);
            p.legFR.z-=5*chase*sin(5*t);
            p.legBL.z-=6*chase*sin(5*t-.23);
            p.legBR.z+=6*chase*sin(5*t-.23);
        },
        wake:settle(.334,.36,.25,(p,t)=>{
            p.earR.splay+=.44*bump(t,.154,.116);
            spring(p,t,.56,.138,12);
            pair(p,bump(t,.58,.12),11,12,24,.69);
            play(p,bump(t,.79,.15));
            p.tail.side+=.56*win(t,.45,.96,.14)*sin(6*t);
        }),
        tap:strike(27,43,18,(p,t,s,up,hit,back)=>{
            lift(p,(s ? 3 : 7)*up);
            p.root.squash+=.09*up-.14*hit;
            p.head.z+=4*hit;
            ears(p,.36*up,.77*bump(t,.365,.215));
            p.tail.lift+=.56*back;
            p.mouth.open=.65*back;
        },.185),
        landing:[-161,.561,.756,31],
        wind:whirl(-3,13,2),
        spinFall(p,t,spin,flat,rise) {
            lift(p,5*spin*swell(t*6)+4*rise);
            ears(p,.54*spin,.72*spin);
            const scramble=flat*sin(9*t);
            p.legFL.z+=7*scramble;
            p.legFR.z-=7*scramble;
            p.legBL.z-=8*scramble;
            p.legBR.z+=8*scramble;
            p.earR.splay+=.64*rise;
        },
        purr360(p,t,joy) {
            const air=hop(p,t,.07,.28,-.25,12)+hop(p,t,.31,.52,-.25,15)+hop(p,t,.57,.86,-.5,20);
            ears(p,.51*air,.67*air);
            p.head.roll+=.2*joy*sin(3*t);
            p.mouth.open=.87*joy;
            flag(p,t,.71+.16*air,.38,-.39,-.27);
            wag(p,8*t,.39*joy,.09);
        },
        stretch(p,t,h) {
            const bounce=swell(t*3);
            p.pelvis.y+=5*bounce-4;
            p.chest.y+=3*bounce;
            p.head.pitch-=.25*bounce;
            p.tail.side+=.51*sin(6*t);
            ears(p,.35*sin(3*t-.21),.44*bounce);
            pant(p,5*t,.68+.27*h);
        },
        meow(p,t,f) {
            const yap=swell(t*3.46);
            call(p,f,.3+.86*yap,7,-.27,4);
            p.pelvis.y-=2*f*yap;
            p.eyes.happy=.85*f*yap;
            ears(p,.31*f*yap,.74*f*swell(3.46*t-.24));
            p.tail.side+=.74*f*sin(3.46*t);
        },
        roll(p,t,over) {
            p.root.pitch-=.51*sin(t+.06);
            lift(p,9*over);
            p.earL.pitch-=.62*swell(t-.12);
            p.earR.pitch-=.58*swell(t-.19);
            p.legBR.z-=6*over;
            p.legBL.z-=6*over;
        }
    });

    // The collie's eye stays level while the shoulders make a low
    // herding arc. The upright ear leads and the bent ear follows.
    function focus(p,w) {
        bow(p,12*w,6*w);
        p.head.pitch-=.15*w;
        p.earL.pitch-=.36*w;
        p.earR.splay+=.39*w;
        p.tail.lift-=.29*w;
    }
    pet('borderCollie',{
        breath:[.76,.67,.035,.4],
        tail:{rest:[-.52,.53,.41,.24],seat:[1.41,-.24],focus:[-.33,.52],call:[.11,.63]},
        idle(p,t) {
            const fix=win(t,.091,.591,.172);
            focus(p,.276*fix);
            p.eyes.lookX=.327*win(t,.079,.46,.119);
            p.earL.pitch-=.134*bump(t,.181,.116);
            p.tail.curlSide+=.154*bump(t,.446,.192);
        },
        walk:gait(46,.63,[.03,.53,.38,.88],8,7,(p,t)=>{
            focus(p,.9);
            p.chest.roll+=.19*sin(t);
            p.pelvis.x-=3.5*sin(t);
            p.head.y=42+.83*cos(2*t-.1);
            p.head.x+=.8*sin(t);
            p.tail.curlSide+=.58*sin(t-.26);
        }),
        run:gait(102,.28,[0,.137,.585,.43],11,13,(p,t)=>{
            focus(p,.49);
            p.head.y=42+2.3*cos(t-.31);
            p.head.z+=4*swell(t+.19);
            p.chest.x+=3*sin(t);
            p.pelvis.x-=3.4*sin(t);
            p.earL.pitch+=.34*swell(t-.27);
            p.earR.splay+=.39*swell(t-.33);
            p.tail.side-=.41*sin(t-.18);
        }),
        sit(p,t) {
            const listen=bump(t,.283,.188);
            look(p,-.101*listen,-.062*listen,.142*listen);
            p.earL.pitch-=.176*listen;
            p.earR.splay+=.155*bump(t,.341,.14);
            p.tail.curlSide+=.17*bump(t,.421,.206);
        },
        loading(p,t) {
            const track=sin(t);
            p.eyes.lookX=.86*sin(t+.067);
            look(p,.46*track,-.23,-.16*track);
            p.chest.x+=5*sin(t-.096);
            p.earR.pitch+=.39*swell(2*t-.18);
            paw(p,1,bump(t,.61,.185),13,18,29,.6);
        },
        lieDown:settle(.653,.479,.758,(p,t)=>{
            const watching=bump(t,.556,.256);
            pair(p,watching,9,0,29,.07);
            p.head.yaw-=.154*watching;
            p.earL.pitch-=.127*watching;
            p.head.z+=3.4*watching;
            p.tail.side-=.204*bump(t,.669,.245);
        }),
        sleep(p,t) {
            p.head.yaw=.08;
            p.head.roll=.06;
            p.head.z=28;
            p.pelvis.x=0;
            pair(p,1,10,0,32,.09);
            p.earL.pitch+=.53-.5*bump(t,.57,.127);
            p.earR.splay+=.34*bump(t,.69,.12);
            p.tail.side=.84;
            p.tail.curlSide=1.17+.28*sin(t);
        },
        wake:settle(.435,.54,.235,(p,t)=>{
            p.earL.pitch-=.69*bump(t,.126,.114);
            look(p,-.46*bump(t,.27,.16));
            const fix=win(t,.32,.87,.17);
            focus(p,fix);
            p.legFL.z+=9*fix;
            p.pelvis.x-=4*fix;
            p.tail.curlSide+=.73*bump(t,.77,.18);
        }),
        tap:strike(24,36,25,(p,t,s,up,hit,back)=>{
            focus(p,.81*up);
            p.head.y+=5*hit;
            p.eyes.lookY=-.55*up;
            p.chest.z+=5*hit;
            p.pelvis.x-=4*(s || -1)*up;
            p.earR.splay+=.38*hit;
            p.tail.side-=.61*(s || -1)*back;
        },.191),
        landing:[-143,.571,.775,43],
        wind:whirl(-4,8,2),
        spinFall(p,t,spin,flat,rise) {
            focus(p,.44*spin);
            p.earL.pitch-=.66*flat;
            p.earR.splay+=.44*flat;
            p.legFL.x-=6*flat;
            p.legBR.z-=9*flat;
            look(p,-.52*rise,0,.21*rise);
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,-6,9,.086,.81);
            // Keep looking inside the turn, then drop into a play bow.
            p.head.yaw-=.63*joy;
            lean(p,-5*joy,-.16*joy);
            bow(p,4*joy,5*joy);
            flag(p,t,.24+.095*cos(n),.59+.13*cos(n-.25),-.49,-.37);
            wag(p,4*t,.41*joy,.18);
            play(p,bump(t,.84,.153));
            p.earL.pitch-=.36*joy;
            p.earR.splay+=.41*joy*swell(n);
        },
        stretch(p,t) {
            const flank=sin(t);
            p.pelvis.x-=6*flank;
            p.chest.x+=3*flank;
            look(p,.32*flank,-.15,-.12*flank);
            p.tail.lift-=1.32;
            p.tail.side-=.6*flank;
            p.earL.pitch-=.36;
            p.earR.splay+=.46*swell(t);
        },
        meow(p,t,f) {
            const woof=swell(t*1.98);
            call(p,f,.5+.56*woof,4,-.21,7);
            p.earL.pitch-=.36*f;
            p.earR.splay+=.49*woof*f;
            p.head.roll+=.24*f;
            p.tail.lift-=.091*f;
        },
        roll(p,t,over) {
            p.root.roll=-.21*sin(t);
            p.root.pitch-=.31*sin(t+.125);
            p.earL.pitch+=.57*over;
            p.earR.splay+=.52*swell(t-.23);
            p.tail.curlSide-=.83*sin(t-.15);
        }
    });

    // Spitz. High wrists and a light, vertical step keep the plume
    // balanced over the back. The wrists relax once seated.
    function salute(p,w) {
        bow(p,-8*w,-4*w);
        p.chest.y+=3*w;
        pair(p,w,13,29,30,.49);
        p.head.roll+=.23*w;
        p.tail.curlSide+=.81*w;
    }
    // Author the coil in the key poses themselves. That way a changing
    // head height cannot furl and unfurl the plume during a transition.
    function plume(p,beat,swing) {
        p.tail.lift=.53+.098*cos(2*beat);
        p.tail.side=-.41+swing*sin(beat);
        p.tail.curlUp=3.63+.19*cos(2*beat-.23);
        p.tail.curlSide=-.2+.36*sin(beat-.15);
    }
    // Rest the white tip beside a haunch. The arc opens sideways as the
    // hips sink, then folds a little farther forward on the way to sleep.
    function seatedPlume(p,t) {
        p.tail.lift=.57;
        p.tail.side=.48+.085*sin(t);
        p.tail.curlUp=.86+.13*sin(t-.15);
        p.tail.curlSide=2.34-.091*sin(t-.17);
    }
    pet('spitz',{
        breath:[1.05,.48,.037],
        idle(p,t) {
            const proud=bump(t,.227,.164);
            bow(p,-1.84*proud,-.79*proud);
            p.earL.splay+=.186*bump(t,.31,.137);
            p.earR.pitch-=.118*proud;
            look(p,.132*bump(t,.632,.235),-.083*proud);
            plume(p,t,.097);
        },
        walk:gait(35,.56,[0,.5,.18,.68],16,8,(p,t)=>{
            const high=swell(2*t-.25);
            bow(p,-4*high,-2);
            p.head.pitch-=.16;
            lean(p,2.9*sin(t),.14*sin(t-.13));
            p.legFL.curl+=.19*ss(0,10,p.legFL.y);
            p.legFR.curl+=.19*ss(0,10,p.legFR.y);
            plume(p,t-.19,.28);
        }),
        run:gait(71,.31,[0,.49,.48,.015],14,11,(p,t)=>{
            const step=swell(2*t-.09);
            p.pelvis.y=26+4*step;
            p.chest.y=28+6*step;
            p.head.y=51+6*swell(2*t-.22);
            p.head.z=24+2*cos(2*t);
            p.chest.z=13;
            p.pelvis.z=-15;
            p.head.pitch-=.18;
            plume(p,t-.14,.16);
            p.earL.pitch+=.26*step;
            pant(p,2*t,.67);
        }),
        sit(p,t) {
            seatedPlume(p,t);
            const turn=bump(t,.275,.178);
            look(p,-.122*turn,-.073*turn,-.108*turn);
            salute(p,.55*bump(t,.613,.212));
        },
        loading(p,t) {
            const plead=win(t,.05,.86,.146);
            pair(p,plead,9,24+5*cos(3*t),21,.84);
            p.chest.y+=4*plead;
            p.head.y+=6*plead;
            look(p,.27*sin(t),-.27*plead,.18*sin(t));
            seatedPlume(p,2*t);
        },
        lieDown:settle(.46,.67,.72,(p,t)=>{
            const nest=bump(t,.582,.282);
            lean(p,2.05*nest,.09*nest);
            p.legFR.z+=2.4*bump(t,.478,.163);
            p.tail.curlSide+=.36*nest;
            p.earR.splay+=.154*bump(t,.727,.164);
        }),
        sleep(p,t) {
            p.head.y+=3;
            p.head.yaw=.54;
            p.head.roll=.25;
            p.tail.side=1.37;
            p.tail.curlSide=2.04+.19*sin(t);
            p.tail.curlUp+=.34*swell(t);
            p.earR.pitch+=.34*bump(t,.58,.08);
            p.earL.splay+=.23*bump(t,.69,.09);
        },
        wake:settle(.59,.4,.28,(p,t)=>{
            const fluff=bump(t,.51,.217);
            bow(p,-6*fluff);
            ears(p,-.29*fluff,.61*fluff*swell(t*4));
            p.head.roll+=.26*fluff*sin(4*t);
            salute(p,bump(t,.77,.15));
        }),
        tap:strike(29,48,21,(p,t,s,up,hit,back)=>{
            p.chest.y+=4*up;
            p.head.pitch-=.16*up;
            p.earL.splay+=.36*hit;
            p.tail.curlSide+=.78*(up-back);
            if (s) paw(p,s,back,19,23,25,.86);
            else pair(p,back,10,18,23,.9);
        },.24),
        landing:[159,.568,.786,26],
        wind:whirl(4,13,2),
        spinFall(p,t,spin,flat,rise) {
            p.tail.curlUp+=.59*spin;
            p.tail.curlSide-=1.21*flat;
            p.earL.splay+=.54*flat;
            p.legFL.x-=8*flat;
            p.legFR.x+=8*flat;
            p.legBR.z-=6*flat;
            bow(p,-6*rise);
            p.head.roll+=.26*rise;
        },
        purr360(p,t,joy) {
            const n=pivot(p,t,7,14,.15,.805);
            lift(p,3*swell(n)*joy);
            flag(p,t,.48+.1*cos(n),3.32+.21*cos(n-.16),.19+.45*sin(n),.29*sin(n-.18));
            look(p,.28*joy,-.22*joy,.15*joy*sin(n));
            salute(p,bump(t,.86,.127));
        },
        stretch(p,t,h) {
            p.chest.y+=4;
            bow(p,-4*swell(2*t),-3*h);
            p.head.roll+=.25*sin(t);
            plume(p,3*t,.31);
            p.earL.splay+=.36*swell(t*2);
            pant(p,6*t,.69);
        },
        meow(p,t,f) {
            const yap=swell(3*t);
            call(p,f,.52+.56*yap,8,-.36,-1);
            p.eyes.happy=.8*f;
            p.earL.pitch-=.36*f*yap;
            p.earR.pitch-=.36*f*swell(3*t-.16);
            p.tail.curlSide+=.94*yap*f;
        },
        roll(p,t,over) {
            p.root.pitch+=.36*sin(t);
            p.head.z-=5*over;
            p.tail.curlUp+=.75*over;
            ears(p,.26*over,-.13);
            lift(p,4*swell(t-.25));
        }
    });
}
