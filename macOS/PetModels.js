'use strict';

// Shell sections relative to the pelvis. The tip extends well past the
// main whorl when the animal rolls over, including at a screen edge.
const hermitShell = [
    [0,11,-1,24.5,24.5,24.5], [-2,19,-10,16,18,16], [-4,27,-16,8,9,8]
];

function axolotlGill(side,joint,index,cranial) {
    const angle=index*.88+.05+joint.pitch*.31;
    const c=Math.cos(angle), s=Math.sin(angle);
    const length=24.5-Math.abs(index)*1.8+index*1.7;
    const branch=(u,v=0,r=3.1-u*.067)=>cranial(
        side*(20+u*c-v*s),2+u*s+v*c+joint.splay*u*.28,-3-u*(.23+index*.105),r);
    return {length,branch};
}

// Dimensions are in joint space, before the common orthographic camera and
// the user's scale. Each breed has one skeleton for flat and shaded drawing.
function registerPetModels({rig, warm, bubbleLetters, ...drawing}) {
    const {sin, cos, PI, min, max, abs} = Math;
    const {clamp, mix, ss, bump, TAU} = CatClips.tools;
    const cool = {...warm, shade:[132,146,174], glow:[194,219,255], bright:.26, back:[177,190,218]};
    const pink = {...warm, shade:[198,128,152], glow:[255,211,202], back:[250,166,178]};
    const cream = '#FFF2D9', cocoa = '#452C2B', slate = '#262331', rose = '#D97879';
    const patterns = petPatterns(drawing);

    // Sections run from the mobile tip to the hinge. Rotate each section
    // about the same anchor so bends stay connected as the head rolls.
    function ear(sections, spring=1) {
        const [bx,by,bz] = sections[sections.length-1];
        return (side, joint) => {
            const pitch = -joint.pitch*spring, spread = -joint.splay*spring;
            const cp=cos(pitch), sp=sin(pitch), cs=cos(spread), ss=sin(spread);
            return sections.map(([x,y,z,hw,hh,th,tilt=0])=>{
                const up=(y-by)*cp-(z-bz)*sp;
                return {x:side*(bx+(x-bx)*cs-up*ss), y:by+(x-bx)*ss+up*cs,
                    z:bz+(y-by)*sp+(z-bz)*cp, hw,hh,th, a:pitch,b:side*(spread+tilt)};
            });
        };
    }
    function pointed(x,y,w,base=16,tip=2.7,spring=.7) {
        return ear([[x,y,-3,tip,tip,tip],[mix(x,base,.28),mix(y,12,.28),-2,w*.58,w*.55,w*.46],
                    [base,15,-1,w,8,w*.84],[base-1,10,0,w*.87,7,w*.7]],spring);
    }
    function round(x,y,r,z=-1) {
        return ear([[x,y,z,r,r*.98,r*.74],[x-2.6,y-3,z,r*.82,r*.86,r*.75]],.32);
    }
    const fold = ear([[24,11,11,5.6,5.1,5.1],[21,16,7,9,6,6.1],[17,15,1,8,6,6.4]],.6);
    const floppy = ear([[27,1,10,4.2,4.4,5.1],[25,10,7,7.1,7,7],
                        [22,16,3,8.9,7.2,8],[17,13,-1,7,6,7]],.82);
    const tucked = ear([[0,2,0,1,1,1],[0,0,0,1,1,1]],0);
    const stocky = {pelvis:[17.5,20],mid:[17.2,20],chest:[17,18.5],neck:[13,15],
        front:[8.7,7.4],back:[[10,12],[8,10]],paw:5.8,foot:[5,7,6]};
    const slim = {pelvis:[13.2,16],mid:[12,15],chest:[13.4,14],neck:[9,10],
        front:[6.1,5.7],back:[[7.5,10],[6.4,8]],paw:4.7,foot:[4,6.8,4.8]};
    const plush = {...stocky,chest:[18.2,20],neck:[16,18],front:[9,7.5]};
    const low = {pelvis:[15.8,18],mid:[15.3,18],chest:[15.5,17],neck:[13,14],
        front:[7.5,6.2],back:[[9,11],[7,9]],paw:5.2,foot:[4.5,6.4,5.5]};
    const puff = (x,y,z,rx,ry,rz)=>({x,y,z,r:[rx,ry,rz]});
    function cheeks(x,y,r) {
        return [-1,1].map(s=>[puff(s*x,y,0,r,r*.85,r*1.15)]);
    }
    function ruff(width,height,count,radius,z) {
        return Array.from({length:count},(_,i)=>{
            const a=i*TAU/count;
            const r=radius*(1-.1*cos(6*a));
            return [puff(sin(a)*width,cos(a)*height,z,r,r,r*.85)];
        });
    }
    const bob = t=>3.3+4.7*Math.pow(sin(PI*t*.76),1.4);
    const plume = t=>4.6+5.8*Math.pow(sin(PI*t*.87),1.1);
    const knot = t=>3.1-1.1*t+5.2*ss(.68,.95,t);

    // Give shortened legs their own elbow lengths, without shortening the
    // controller's tap target. The radius profile is used by floor contact too.
    function add(key, spec) {
        const {fur, skull, ears, tail, eye=cream, lid=cocoa, nose=rose, muzzle, word='MEOW',
            body, head=.86, scale=1, light=warm, extra=[], length=0, gait={}}=spec;
        const [tailLen,tailR0,tailR1,tailR] = tail;
        const leg=spec.leg;
        const limbs=leg ? {upper:leg/2,fore:leg/2,thigh:leg*.55,shin:leg*.51} : {};
        const parts=extra.slice();
        if (muzzle) parts.push([muzzle]);
        const coat = {fur,rim:spec.rim || '#55392F',eye,pupil:spec.pupil || '#241821',lid,
            spin:[[255,255,255],[74,48,50]],mouth:'#772436',nose, ...spec.colors};
        rig.addAnimal(key, {
            head, scale, headPull:spec.pull || .86, body, ears, earLoose:true, earRim:false,
            earMelt:spec.melt || 2.2, tailR, kind:spec.dog ? 'dog' : key,
            dim:{skull,tailLen,tailR0,tailR1,eyeAz:.49,eyeEl:.15,eyeR:5.55,eyeW:1.55,
                spinEl:1.03,...limbs,...spec.dim},
            coats:{[key]:coat}, light, word, mouth:false, eyes:!spec.raisedEyes,
            skull:()=>parts, form:spec.form, bubble:spec.bubble ?? 5, sleepOffset:spec.sleepOffset ?? 8,
            pose(p,t) {
                bubbleLetters(p,t);
                const letters = t.LETTERS;
                letters.A ??= rig.canine.LETTER.A;
                letters.R ??= rig.canine.LETTER.R;
                letters.K ??= [7,[[0,0],[0,10]],[[7,0],[0,5],[7,10]]];
                letters.C ??= [8,[[8,1],[5,0],[2,1],[0,5],[2,9],[5,10],[8,9]]];
                letters.Q ??= [9,...letters.O.slice(1),[[5,6],[9,11]]];
                letters.I ??= [3,[[1.5,0],[1.5,10]]];
                letters.L ??= [7,[[0,0],[0,10],[7,10]]];
                letters.B ??= [7,[[0,0],[0,10],[4,10],[7,8],[6,6],[3,5],[0,5]],
                    [[0,0],[4,0],[6,1],[6,3],[4,5]]];
                letters.T ??= [8,[[0,0],[8,0]],[[4,0],[4,10]]];
                const adjusted=proportion(p,gait,length);
                if (leg) quadruped(adjusted,spec);
                if (spec.raisedEyes && p.spinner.alpha>0) {
                    // Both eyes live above the forehead. The normal loading
                    // decal would land behind them, deep inside the skull.
                    adjusted.overhead=p.spinner;
                    adjusted.spinner={...p.spinner,alpha:0};
                }
                return spec.adapt ? spec.adapt(adjusted) : adjusted;
            },
            paint:(c,m,p,t,style)=>patterns.paint(c,m,p,t,style,spec),
            face:(c,m,p,t,style)=>patterns.face(c,m,p,t,style,spec),
        });
        animate(key,spec);
    }

    // Retarget after input blending. Do not edit the controller's cached pose:
    // the shadow, the lit surface and the next transitional frame all read it.
    function proportion(input,g,length) {
        const p = {...input, head:{...input.head}, chest:{...input.chest},
            pelvis:{...input.pelvis}, tail:{...input.tail}};
        const level=articulation(p);
        const upright=ss(21,45,p.head.y)*level;
        const down=(1-ss(15,27,p.head.y))*level;
        const seated=ss(7,18,p.chest.y-p.pelvis.y)*upright;
        const stand=upright-seated;
        const lower=g.lower||0;
        p.chest.y -= lower*(stand+.74*seated);
        p.pelvis.y -= lower*stand;
        p.head.y += ((g.neck||0)-lower)*upright + (g.pillow||0)*down;
        p.pelvis.z -= length*stand;
        p.chest.z += .32*length*stand;
        p.head.z += (.48*length+(g.sniff||0))*stand;
        if (g.reach) p.head.z+=g.reach*seated;
        if (g.height) {
            p.head.y += g.height*seated;
            p.chest.y += g.height*seated*.62;
        }
        if (g.plume) {
            p.tail.side+=.34*down;
            p.tail.curlSide-=.58*down;
        }
        return p;
    }

    // Work in the animal's frame. In particular, the fall clip bakes the
    // translation of the rolling body into every joint, including the paws.
    function quadruped(p,spec) {
        const {leg,gait:g}=spec;
        const fall=ss(.28,1.55,abs(CatPose.wrap(p.root.roll)));
        const upright=articulation(p);
        const short=clamp((22-leg)/8);
        const reach=ss(26,40,max(p.legFL.z,p.legFR.z))*upright*ss(-2,5,p.pelvis.y-p.chest.y);
        // Bring the shoulder forward on a deep stretch or a tap. The ground
        // target itself is shared with the impact marks and yarn controller.
        p.chest.z+=reach*(1+short*7);
        p.head.z+=reach*short*3;
        p.pelvis.y-=short*reach*ss(23,32,p.pelvis.y)*5;
        // Leave a little space between the cheek and the folded wrists.
        p.head.z+=fall*5;
        p.head.x-=fall*3;
        for (const id of ['legFL','legFR','legBL','legBR']) {
            const front=id[3]==='F', side=id[4]==='L' ? 1 : -1;
            const base=front ? p.chest : p.pelvis;
            const foot=p[id]={...p[id]};
            // The controller lengthens a stride again at desktop speed.
            // Keep planted paws down and compress the horizontal excursion.
            const lift=front ? ss(21,42,foot.y)*ss(11,23,abs(foot.x)) : 0;
            const limit=upright*(front ? 1-max(reach,lift) : 1)*(1-sitting(p));
            if (limit) {
                const span=leg*(front ? .86 : .93);
                const dz=foot.z-base.z, dx=foot.x-base.x-side*9;
                const weight=limit*ss(span,span*1.43,Math.hypot(dx,dz));
                foot.x=mix(foot.x,base.x+side*9+clamp(dx,-span,span),weight);
                foot.z=mix(foot.z,base.z+clamp(dz,-span,span),weight);
            }
            if (lift) {
                foot.x=mix(foot.x,base.x+side*(12+leg*.88),lift);
                foot.y=mix(foot.y,base.y+leg*.53,lift);
                foot.z+=lift*(2+short*3);
                foot.curl=mix(foot.curl,.15,lift);
            }
            if (fall) {
                // Fold the forepaws towards the bib. The hind feet open a
                // little further and retain the recoil and alternating kick.
                const spread=front ? g.fold ?? .19 : g.kick ?? .43;
                const x=base.x+side*(9+leg*spread);
                const kick=side*sin(4*p.eyes.phase+(front ? .8 : 0));
                const y=base.y-9.6-leg*(front ? .78 : .74)+kick*1.1;
                const z=base.z-(front ? 5 : 1);
                foot.x=mix(foot.x,x+.17*(foot.x-x),fall);
                foot.y=mix(foot.y,y+.17*(foot.y-y),fall);
                foot.z=mix(foot.z,z+.26*(foot.z-z)+kick*1.5,fall);
                // The wrists fold towards the chest, but the soles face out.
                // Keep the toes pointing forward along the reclining body.
                foot.curl=mix(foot.curl,front ? .22 : .1,fall);
            }
        }
        const tail=p.tail;
        if (g.lowTail) {
            // Also covers wake-up stretches and live grabs, which replace
            // the clip tail after the stride has been sampled.
            const high=ss(.05,1,tail.lift)*upright;
            tail.lift-=high*g.lowTail;
            tail.curlUp-=high*g.lowTail*.43;
        }
        if (spec.carriage) {
            // Foreshortening can put an upright tail between the ears.
            // Ease only the elevation over the whole forward hemisphere;
            // never steer the tail sideways or reverse the tip's motion.
            const facing=max(0,cos(p.root.yaw));
            const dip=facing*facing*upright*ss(12,21,p.head.y)*(1-ss(.84,1.9,abs(tail.side)));
            // Lower gradually with the head. A paw can cover the entire
            // distance to its target in a single frame on a click.
            const low=1-ss(19,36,p.head.y);
            tail.lift-=dip*max(0,tail.lift+.54*tail.curlUp+.37+.39*low);
        }
        if (fall) {
            // The tail trails along the ground as the hips roll over.
            // Express that direction in the rotating body's local frame.
            // Otherwise the base can point straight down, making the floor
            // constraint flip the whole tail to the other side on landing.
            const c=cos(p.root.roll), s=sin(p.root.roll);
            tail.side=mix(tail.side,Math.atan2(.69*c-.24*s,.68),fall);
            tail.lift=mix(tail.lift,Math.asin(-.69*s-.24*c),fall);
            tail.curlSide=mix(tail.curlSide,g.plume ? -.88 : -.52,fall);
            tail.curlUp*=1-fall*.67;
        }
    }

    // The base follows the hips, with a delayed bend travelling to the tip.
    // Carriage angles are local to the spine, independent of camera bearing.
    function carryTail(tail,carriage,name,phase) {
        const [walkLift,walkCurl,runLift,runCurl,swing]=carriage;
        const rest=name==='idle', run=name==='run';
        const beat=run ? phase : phase*2;
        const wag=rest ? phase*2 : phase;
        const lift=rest ? -.71 : run ? runLift : walkLift;
        const bend=rest ? .91 : run ? runCurl : walkCurl;
        tail.lift=lift+(rest ? .025 : run ? .086 : .052)*cos(beat-.83);
        tail.curlUp=bend+(rest ? .07 : .14)*cos(beat-1.9);
        tail.side=(rest ? -.43 : 0)+swing*.42*sin(wag-.65);
        tail.curlSide=(rest ? -.35 : 0)+swing*.83*sin(wag-1.51);
        tail.wave=swing*(rest ? .61 : .42);
        tail.phase=wag;
    }

    function animate(key, spec) {
        const g=spec.gait || {};
        // A positive turn rotates the rear towards -x. Countersteer so the
        // tail lags behind the hips instead of accelerating into the turn.
        const own=CatClips.own[key]={swish:-(g.swish ?? .85)};
        const base=spec.dog ? CatClips.own.dog : {};
        for (const name of CatClips.names) {
            own[name]=(t,yaw,original)=>{
                const cycle=name==='walk' && g.quickSteps ? (2*t)%1 : t;
                const p=base[name] ? base[name](cycle,yaw,original) : original(cycle,yaw);
                const run=name==='run', moving=run || name==='walk';
                const phase=TAU*t;
                if (moving) {
                    const beat=TAU*cycle*(run ? 1 : 2);
                    const lift=(g.bounce||0)*(.5-.5*cos(beat))*(run ? 1.65 : 1);
                    p.head.y+=lift;
                    p.chest.y+=lift*.68;
                    p.pelvis.y+=lift*.3;
                    p.head.roll+=(g.rock||0)*sin(phase);
                    p.earL.pitch+=lift*.066;
                    p.earR.pitch+=lift*.066;
                    if (g.pace) {
                        for (const id of ['legBL','legBR','legFL','legFR']) {
                            const foot=p[id], mid=id[3]==='B' ? -17 : 17;
                            foot.y*=g.pace;
                            foot.z=mid+(foot.z-mid)*g.pace;
                        }
                    }
                }
                if (name==='sit' || name==='idle' || name==='loading') {
                    // Fold, shake and settle the ears after turning the head.
                    const twitch=bump(t,.31,.044)-.38*bump(t,.364,.052);
                    p.earR.splay+=(g.flick || .19)*twitch;
                    p.earL.pitch+=(g.flick || .19)*.58*bump(t,.39,.055);
                    p.head.pitch+=(g.nod||0)*sin(phase*2);
                    p.head.roll+=(g.tilt||0)*bump(t,.25,.15);
                    if (g.wave) p.tail.curlSide+=g.wave*sin(phase*2);
                }
                if (spec.carriage && (moving || name==='idle'))
                    carryTail(p.tail,spec.carriage,name,phase);
                if (spec.motion) spec.motion(p,name,t,moving,run);
                if (name.startsWith('paw') && g.raise) {
                    for (const arm of [p.legFL,p.legFR]) {
                        // Short limbs lift out in front of the body. Keep the
                        // last part of the swing and its click coordinates.
                        const lift=ss(7,37,arm.y);
                        arm.y=mix(arm.y,g.raise*min(1,arm.y/55),lift);
                        arm.x*=1-(g.narrow||0)*lift;
                        arm.z=mix(arm.z,max(arm.z,g.forward||16),lift);
                    }
                }
                return p;
            };
        }
    }

    // Following stops for about 1 s standing, then 1.2 s sitting before
    // lying down. Put each signature gesture in the first quarter of one
    // of those four-second loops. Save later beats for longer previews.
    function seated(name) { return name==='sit' || name==='loading'; }
    function lean(p,amount) {
        p.chest.y-=amount*.55;
        p.head.y-=amount;
        p.head.z+=amount*.53;
        p.head.pitch+=amount*.012;
    }
    function bound(p,height) {
        p.root.y+=height;
        p.shadow.scale*=1-.014*height;
        p.shadow.alpha*=1-.025*height;
    }
    function shoulderRoll(p,phase,amount) {
        p.chest.roll+=amount*sin(phase);
        p.pelvis.roll-=amount*sin(phase-.38);
        p.head.x+=amount*12*sin(phase-.4);
    }
    add('scottishFold', {
        leg:19, carriage:[.53,1.12,.12,.48,.32],
        fur:'#C7AF96', skull:[29,23,22.4], head:.88, ears:fold, body:stocky, extra:cheeks(19,-6,10.8),
        tail:[43,6.6,4.6], eye:'#FFE49C', dim:{eyeAz:.52,eyeR:6.2}, nose:'#A35C54',
        earColor:'#937465', muzzleColor:cream, tabby:'#91705E', bands:4,
        gait:{lower:2,neck:-1,flick:.43,tilt:-.16,wave:.18,bounce:1.3,rock:.054,pillow:5},
        motion(p,name,t) {
            // Tip the round face towards the paw and knead twice.
            if (!seated(name) && name!=='idle') return;
            const left=name==='sit' ? bump(t,.12,.085) : bump(t,.47,.12);
            const right=name==='sit' ? bump(t,.22,.085) : bump(t,.63,.12);
            p.legFL.y+=left*8;
            p.legFR.y+=right*8;
            p.head.roll+=.19*(right-left);
            p.earL.pitch+=.44*left;
            p.earR.pitch+=.44*right;
            lean(p,(left+right)*3);
        },
    });
    add('japaneseBobtail', {
        leg:21, carriage:[.89,.32,.62,.46,.56],
        fur:'#F9F1DF', skull:[25,20.6,21], head:.86, ears:pointed(19,37,10), body:slim,
        tail:[15,4,7,bob], tip:slate, eye:'#91CCAA', colors:{eyeR:'#EEB250'},
        earColor:slate, otherEar:'#CF6C2F', muzzleColor:'#FFFAED',
        gait:{swish:.35,bounce:2.8,rock:.058,neck:1,pillow:3,kick:.56},
        motion(p,name,t,moving,run) {
            if (moving) {
                p.tail.lift+=.32*sin(2*TAU*t);
                if (run) bound(p,4*bump(t,.36,.14));
            } else if (seated(name)) {
                // Beckon with one paw, folding the wrist on each beat.
                const wave=ss(.03,.13,t)*(1-ss(.46,.65,t));
                const tap=cos(TAU*5*t);
                tuckTo(p.legFR,wave,-24,37+5*tap,26-3*tap);
                p.legFR.curl=wave*(.52-.44*tap);
                p.head.roll-=.18*wave;
            }
        },
    });
    add('britishShorthair', {
        leg:19.5, carriage:[.25,.96,-.04,.49,.25],
        fur:'#8496AC', skull:[29,23,23.5], head:.9, ears:pointed(20,29,9,17,5.1,.42),
        tail:[44,7.2,5.6], body:stocky, extra:cheeks(19,-6,12),
        eye:'#FFBD50', nose:'#504052', pupil:'#281B21', light:cool, muzzleColor:'#BAC5D4',
        dim:{eyeAz:.5,eyeR:5.9,eyeW:1.74}, earInner:'#BC888D',
        gait:{lower:1.5,neck:-.8,nod:.04,bounce:.48,rock:.04,pillow:5,wave:.2},
        motion(p,name,t,moving) {
            if (moving) shoulderRoll(p,TAU*t,.084);
            if (seated(name) || name==='idle') {
                const nod=name==='idle' ? bump(t,.15,.145) : bump(t,.67,.22);
                const blink=name==='idle' ? bump(t,.16,.09) : bump(t,.68,.115);
                p.eyes.open*=1-ss(0,.84,blink);
                lean(p,nod*5);
                p.legFL.x+=2; p.legFR.x-=2;
            }
        },
    });
    add('munchkin', {
        leg:14, carriage:[.68,1.09,.22,.48,.36],
        fur:'#E7AD6A', skull:[26,21,21], head:.84, ears:pointed(16,35,10,15),
        tail:[47,5.1,3.7], body:low, dim:{eyeR:5.9},
        eye:'#ADDBAC', muzzleColor:cream, chest:cream, socks:cream, tabby:'#B26338', bands:5,
        length:3, gait:{lower:9,neck:-2,pace:.63,quickSteps:true,bounce:1.1,rock:.083,pillow:2,tilt:.12,fold:.05},
        motion(p,name,t) {
            if (!seated(name)) return;
            // Balance on the haunches with both little mittens tucked in.
            const peek=bump(t,.19,.185);
            p.head.y+=7*peek;
            p.chest.y+=4*peek;
            for (const side of [-1,1]) {
                const paw=side>0 ? p.legFL : p.legFR;
                tuckTo(paw,peek,side*7,18+side*2*sin(4*TAU*t),22);
                paw.curl=peek;
            }
        },
    });
    add('ragdoll', {
        leg:20.5, carriage:[.21,.86,-.19,.48,.33],
        fur:'#F6E6CF', skull:[27,22,22], head:.89, ears:pointed(20,36,11.4,17,3.6,.55),
        tail:[53,5,7,plume], body:plush, extra:cheeks(21,-6,10), eye:'#68BEFB',
        dim:{eyeW:1.78,eyeR:6.05}, lid:cream, earColor:'#644344', earInner:'#C88789',
        sleepOffset:14, bubble:9,
        muzzleColor:'#FFF9EC', chest:'#FFF9EC', socks:'#FFFDF0', tailColor:'#684644',
        gait:{plume:true,bounce:1,tilt:-.1,pillow:9,lowTail:.22,swish:.7,fold:.07},
        motion(p,name,t) {
            const flop=seated(name) ? bump(t,.21,.205) : name==='lieDown' ? bump(t,.65,.3) : 0;
            p.head.roll+=.29*flop;
            p.head.x-=5*flop;
            p.legFR.z+=9*flop;
            p.chest.x-=2*flop;
            p.eyes.open*=1-.47*flop;
            p.tail.curlSide+=.55*flop;
        },
    });
    add('bengal', {
        leg:22, carriage:[.42,1.21,.09,.32,.43],
        fur:'#D58B45', skull:[24.5,20,21.8], head:.84, ears:pointed(17,32,9,16,3.6),
        tail:[55,5.2,3.8], body:slim, eye:'#ABDA83', nose:'#9B4B42', muzzleColor:cream,
        chest:'#F6CD92', tabby:'#5D3020', bands:6, length:1.6,
        gait:{neck:2,sniff:2,bounce:2.3,rock:.045,pillow:4,flick:.32,kick:.6},
        motion(p,name,t,moving,run) {
            if (run) bound(p,5*bump(t,.37,.14));
            if (moving) shoulderRoll(p,TAU*t,.11);
            const crouch=name==='idle' ? bump(t,.16,.155) : name==='walk' ? .57 : 0;
            lean(p,8*crouch);
            if (name==='idle') {
                p.pelvis.x+=crouch*2.4*sin(TAU*5*t);
                p.tail.curlSide+=.66*crouch*sin(TAU*5*t-.8);
            }
        },
    });
    add('sphynx', {
        leg:21.5, carriage:[.66,1.56,.19,.67,.48],
        fur:'#E2AA9F', skull:[23.8,20,21.3], head:.89, ears:pointed(26,43,13,17,2.8,.88),
        tail:[53,3.8,1.65], body:slim, light:pink, eye:'#9BE4DC', nose:'#A8555C',
        sleepOffset:17, bubble:14,
        dim:{eyeAz:.53,eyeR:6.1,eyeTilt:.16,eyeH:.85}, earInner:'#BF6D78',
        gait:{neck:1.5,bounce:1.7,nod:.08,tilt:.12,rock:.05,pillow:4,flick:.38,fold:.31},
        motion(p,name,t) {
            if (seated(name) || name==='idle' || name==='wake') {
                // The ears pick up a sound just before the head turns.
                const idle=name==='idle';
                const listen=idle ? bump(t,.15,.13) : bump(t,.6,.19);
                p.earL.splay+=.42*(idle ? bump(t,.11,.1) : bump(t,.53,.17));
                p.earR.pitch-=.43*listen;
                p.head.yaw+=.31*listen;
                p.head.z+=4*listen;
                p.tail.curlSide+=.81*(idle ? bump(t,.21,.15) : bump(t,.73,.18));
            }
        },
    });
    add('persian', {
        leg:18, carriage:[.04,.79,-.25,.44,.24],
        fur:'#F9F1E7', skull:[28,23,21.5], head:.91, ears:pointed(19,29,10,16,5,.48),
        extra:ruff(22,15.5,12,10.6,-2), tail:[50,6,8,t=>plume(t)+1.6], body:plush, light:cool,
        eye:'#70CEDB', colors:{eyeR:'#FBB951'}, dim:{eyeAz:.52,eyeR:6.1,eyeW:1.73},
        nose:'#CA7D84', muzzleColor:'#FFE1D1', chest:'#FFFDF6', earInner:'#E6A39C',
        gait:{lower:3,plume:true,bounce:.8,rock:.04,lowTail:.3,swish:.55,pillow:10,tilt:.1},
        motion(p,name,t) {
            if (!seated(name) && name!=='idle') return;
            const doze=name==='sit' ? bump(t,.235,.23) : bump(t,.55,.32);
            p.eyes.open*=1-ss(.18,.75,doze);
            lean(p,9*doze);
            p.head.roll+=.13*doze;
            p.earL.pitch+=.22*doze;
            p.earR.pitch+=.22*doze;
            if (seated(name)) p.tail.curlSide+=1.36*doze;
        },
    });

    add('jackRussell', {
        leg:18, carriage:[.94,.55,.66,.34,.65],
        dog:true, word:'ARF', fur:'#FCF4E2', skull:[24,20,21], ears:floppy,
        tail:[31,4.2,2.6], tailColor:'#B35B30', tip:cream, body:low,
        earColor:'#9A4728', eye:'#FFD18E', nose:'#20181B',
        muzzle:puff(0,-5,18.5,10,8,10), muzzleColor:'#FFF2DC',
        dim:{eyeEl:.26,eyeAz:.47,spinEl:1.15}, length:1,
        gait:{lower:4,pace:.88,bounce:3.1,rock:.054,tilt:.19,nod:.05,flick:.37,pillow:3,kick:.58},
        motion(p,name,t,moving,run) {
            // A springy takeoff, then the soft ears catch up.
            const jump=run ? bump(t,.37,.16) : name==='idle' ? bump(t,.15,.095) : 0;
            bound(p,7*jump);
            const flap=moving ? sin(TAU*t*2-.75) : jump;
            p.earL.pitch+=.38*flap;
            p.earR.pitch+=.38*flap;
            if (name==='idle' || moving) {
                p.tail.side+=.33*sin(TAU*t*(moving ? 2 : 6));
                p.tail.lift+=name==='idle' ? 1.24 : 0;
            }
        },
    });
    const alert = pointed(23,37,10,18,3.4,.8);
    const bent = ear([[25,21,11,4.3,3.4,4],[23,26,4,6,6,6],[18,15,0,9.9,9,8]],.74);
    add('borderCollie', {
        leg:21.5, carriage:[-.21,.67,-.16,.38,.5],
        dog:true, word:'WOOF', fur:'#30323D', skull:[25,21,21.7], head:.9,
        ears:(s,j)=>s===1 ? alert(s,j) : bent(s,j), extra:cheeks(18,-7,10.6),
        tail:[48,5.7,6,plume], tip:'#FFF8E8', body:{...plush,pelvis:[15,18],mid:[14.5,18]},
        light:cool, eye:'#F1B75B', colors:{eyeL:'#8FD5ED'}, lid:cream, nose:'#1C1821',
        muzzle:puff(0,-5,19,10.6,8.4,10.8), muzzleColor:'#FFF8E8', chest:'#FFF8E8', socks:'#FFF8E8',
        dim:{eyeEl:.23,eyeAz:.49,spinEl:1.18}, length:2,
        gait:{neck:2,bounce:2.2,tilt:-.23,rock:.043,swish:.55,lowTail:.55,pillow:3,fold:.27},
        motion(p,name,t,moving,run) {
            // Sink onto the forelegs with the ears cocked at the target.
            const focus=moving ? (run ? .42 : .86) : name==='idle' ? bump(t,.16,.155) : 0;
            lean(p,11*focus);
            p.head.pitch-=.21*focus;
            p.earL.pitch-=.33*focus;
            p.earR.splay+=.26*focus;
            p.tail.lift-=.22*focus;
            if (seated(name)) p.head.roll+=.29*bump(t,.18,.16);
        },
    });
    add('spitz', {
        leg:18.5,
        dog:true, word:'WOOF', fur:'#F2C37F', skull:[26,21.5,21.2], head:.87,
        ears:pointed(19,36,10,16,3.6,.54), extra:ruff(20.5,14,11,9,-4),
        tail:[51,6,8,plume], tip:cream, body:plush, eye:'#FFE6AC', nose:'#2A1E22',
        muzzle:puff(0,-5.4,19,9.6,7.8,8.6), muzzleColor:cream, chest:cream, socks:cream,
        dim:{eyeEl:.21,eyeAz:.5,spinEl:1.15}, gait:{lower:2,bounce:2.6,rock:.08,pillow:5,swish:.36},
        motion(p,name,t,moving) {
            if (moving) {
                for (const arm of [p.legFL,p.legFR]) {
                    arm.y*=1.32;
                    arm.curl+=.17*ss(0,10,arm.y);
                }
            } else if (seated(name)) {
                const perk=bump(t,.13,.1)+.69*bump(t,.27,.105);
                p.head.y+=4*perk;
                p.chest.y+=3*perk;
                p.legFL.y+=13*perk;
            }
        },
        adapt(p) {
            const curl=ss(20,38,p.head.y)*articulation(p);
            p.tail.curlUp=mix(p.tail.curlUp,3.65+.17*sin(p.tail.curlSide),curl);
            p.tail.side=mix(p.tail.side,-.41+.23*sin(p.tail.side),curl);
            p.tail.lift=mix(p.tail.lift,.48+.15*sin(p.tail.lift),curl);
            p.tail.curlSide=p.tail.curlSide*(1-.65*curl)-1.75*toppling(p);
            return p;
        },
    });
    add('possum', {
        leg:16.5, carriage:[-.48,.86,-.37,.62,.43],
        word:'PEEP', fur:'#8C8996', skull:[24.5,20,20.6], head:.83, ears:round(20,18,9),
        body:low, tail:[59,5.2,1.9], earColor:slate, earInner:'#EEA199', tailColor:'#F19D96',
        nose:'#D66A75', muzzle:puff(0,-6,21,7.8,6.8,11), muzzleColor:'#FFF0D9', chest:cream,
        eye:'#FEF7EE', lid:cream, socks:'#F6B1A4', light:cool, dim:{eyeAz:.52,eyeEl:.19,spinEl:1.14},
        gait:{lower:6,neck:-3,lowTail:.88,pace:.78,rock:.09,sniff:4,wave:.36,nod:.09,pillow:6,fold:.02},
        motion(p,name,t,moving) {
            if (seated(name) || name==='sleep') p.tail.curlSide+=.6*sin(t*TAU);
            if (moving || name==='idle' || seated(name)) {
                const sniff=sin(TAU*(moving ? 2 : 6)*t);
                p.head.pitch+=.088*sniff;
                p.head.z+=1.32*sniff;
                p.tail.curlUp+=.17*sin(t*TAU);
            }
            if (name==='spinFall') {
                const still=ss(.6,.68,t)*(1-ss(.8,.86,t));
                p.eyes.open*=1-still;
                p.earL.splay+=.45*still;
                p.earR.splay+=.45*still;
            }
        },
    });
    add('otter', {
        leg:16, carriage:[-.36,.18,-.34,.13,.28],
        word:'PEEP', fur:'#976044', skull:[26.8,20.3,21], ears:round(23,11,6.4),
        body:low, tail:[47,10,2.7], length:4.6, lid:slate, nose:'#3B2424', earInner:'#543333',
        muzzle:puff(0,-5,19,12.5,8.6,6.5), muzzleColor:'#F9DCB2', chest:'#F4D6A6', socks:'#55342B',
        dim:{eyeEl:.19,eyeR:5.1,eyeAz:.54}, extra:cheeks(17,-6,10.2),
        gait:{lower:6,neck:-3,sniff:4,bounce:2,pace:.8,nod:.05,pillow:6,height:4,fold:-.14,kick:.36},
        adapt:trailingTail,
        motion(p,name,t,moving) {
            // Fold the forepaws together against the bib at rest.
            const hold=ss(9,21,p.chest.y-p.pelvis.y)*(1-ss(6,20,max(p.legFL.y,p.legFR.y)));
            const rub=seated(name) ? bump(t,.17,.165) : 0;
            for (const paw of [p.legFL,p.legFR]) {
                paw.y+=hold*(16+.9*sin(2*TAU*t))+rub*(16+3*cos(TAU*t*6));
                paw.x*=1-.42*hold;
                paw.z+=hold*4+rub*6;
            }
            p.eyes.happy+=rub*(1-p.eyes.happy);
            if (moving) {
                p.pelvis.x+=2*sin(TAU*t);
                p.chest.x-=2*sin(TAU*t);
            }
        },
    });
    add('capybara', {
        leg:17.5,
        word:'PEEP', fur:'#C18B5C', skull:[25,21.8,23], head:.9, ears:round(16,20,6.4,-5),
        body:{...stocky,pelvis:[20,22],mid:[19.5,21],chest:[18,20]}, tail:[3,2,1.8], length:3.5,
        muzzle:puff(0,-4.4,18.6,16.9,13,15.7), muzzleColor:'#83563D', nose:'#3D2620',
        eye:'#F4D497', dim:{eyeAz:.72,eyeR:4.85,eyeEl:.31,eyeH:.8,eyeW:1.24,spinEl:1.1},
        earColor:'#885339', earInner:'#543125', socks:'#774737',
        gait:{lower:5,neck:-4,pace:.71,swish:0,bounce:.68,rock:.07,pillow:8,nod:.04,tilt:.09,kick:.29},
        motion(p,name,t,moving) {
            if (moving) {
                p.pelvis.y=mix(p.pelvis.y,27,.45);
                p.chest.y=mix(p.chest.y,29,.52);
                p.head.y=mix(p.head.y,48,.53);
            }
            if (name==='idle' || seated(name)) {
                const relax=name==='sit' ? bump(t,.22,.215) : bump(t,.59,.32);
                lean(p,5*relax);
                p.eyes.open*=1-ss(.24,.8,relax);
                p.earR.pitch+=.31*bump(t,name==='sit' ? .27 : .84,.074);
            }
        },
    });
    add('giantPanda', {
        leg:18.5,
        word:'HUFF', fur:'#F7F3DF', skull:[29.5,24.3,23], head:.93, scale:.96,
        ears:round(21,19.6,10.7,-2), earColor:slate, earInner:'#514759', light:cool, sleepOffset:13,
        tail:[11,4.3,6.6], body:{...stocky,pelvis:[19.5,23],mid:[18.5,22],chest:[20,21],
            front:[10,8.5],paw:7,foot:[5.4,7.8,7]},
        nose:slate, eye:'#FFFAEE', lid:cream, dim:{eyeR:5.05,eyeEl:.13,eyeAz:.46},
        muzzleColor:'#FFFDF2', socks:slate,
        gait:{lower:3,pace:.73,bounce:1.8,rock:.125,pillow:9,swish:.25,nod:.04,tilt:.13,fold:-.09,kick:.49},
        motion(p,name,t,moving) {
            if (moving) shoulderRoll(p,TAU*t,.17);
            if (!seated(name)) return;
            const rock=sin(2*TAU*t);
            p.head.x+=4*rock;
            p.chest.x+=3*rock;
            for (const side of [-1,1]) {
                const paw=side>0 ? p.legFL : p.legFR;
                Object.assign(paw,{x:side*12,y:12+side*4*rock,z:21,curl:.81});
                const heel=side>0 ? p.legBL : p.legBR;
                heel.x=side*20;
                heel.z=14;
            }
        },
    });
    add('wolf', {
        leg:22, carriage:[-.55,.55,-.35,.31,.24],
        dog:true,word:'HOWL',fur:'#748598', skull:[25.8,21,23], head:.89, bubble:11, sleepOffset:12,
        ears:pointed(20,39,11.6,17,2.6,.66), body:{...plush,mid:[14,17],pelvis:[15,18]},
        tail:[47,6,6,plume], tip:'#364252', length:2.7,
        extra:cheeks(20,-5,10.2), eye:'#FFD363', light:cool, earInner:'#545061', nose:'#1D1B24',
        muzzle:puff(0,-5,21,9.6,8,12), muzzleColor:'#F5F2E7', chest:'#F5F2E7', socks:'#D4D9DF',
        dim:{eyeAz:.47,eyeEl:.23,eyeTilt:-.13,eyeR:5.25,spinEl:1.2},
        gait:{neck:1,lowTail:.72,swish:.58,bounce:1.4,sniff:2,nod:.045,pillow:4,kick:.52},
        motion(p,name,t,moving) {
            if (moving) lean(p,4);
            if (seated(name)) {
                const listen=bump(t,.19,.18);
                p.earR.pitch-=.46*listen;
                p.head.yaw-=.39*listen;
            }
            p.tail.side*=.72;
        },
        adapt(p) {
            // Volume changes also overlay a howl onto the live gait.
            p.head.pitch-=.28*p.fx.meow;
            p.head.y+=2*p.fx.meow;
            return p;
        },
    });
    add('lion', {
        leg:21, carriage:[-.55,1.08,-.29,.73,.44],
        word:'ROAR',fur:'#EFAE50', skull:[26.5,22,22.5], head:.89,scale:.94,
        ears:round(23,22,8,4), earInner:'#6C3226', body:stocky, tail:[54,3,5,knot], tip:'#753720',
        extra:ruff(29,26,15,11.2,-5), nose:'#512423', eye:'#FFF4CE',
        muzzleColor:'#FFE0A4', chest:'#FFDB9F', dim:{eyeEl:.18,eyeAz:.48,eyeR:5.85},
        gait:{lowTail:.37,bounce:1.15,rock:.055,swish:.68,pillow:10,tilt:.12,fold:.35},
        motion(p,name,t,moving) {
            if (moving) {
                p.head.y+=3;
                shoulderRoll(p,TAU*t,.09);
            }
            const toss=name==='wake' ? bump(t,.74,.2) : name==='idle' ? bump(t,.16,.155) : 0;
            p.head.roll+=.22*toss*sin(5*TAU*t);
            p.head.y+=4*toss;
            p.tail.curlSide+=.45*toss;
        },
        sleepOffset:14, bubble:8,
    });
    add('tiger', {
        leg:21.5, carriage:[-.28,.94,-.12,.52,.34],
        word:'ROAR',fur:'#F18A32', skull:[28.4,22,23.3], head:.88,
        ears:round(21,19,9), earColor:'#372125', earInner:'#FFD3AB', body:stocky,
        extra:cheeks(19,-5,11.5), eye:'#FFEAB0', tail:[52,5.8,4.2], nose:'#9E4A43',
        muzzleColor:'#FFF4D8', chest:'#FFF4D8', tabby:'#392024', bands:6,
        dim:{eyeEl:.16,eyeAz:.48,eyeR:5.8}, length:1.2,
        gait:{lowTail:.26,bounce:2,rock:.044,sniff:1.6,tilt:-.09,pillow:6,kick:.55},
        motion(p,name,t,moving,run) {
            if (moving) {
                shoulderRoll(p,TAU*t,.155);
                lean(p,run ? 3 : 7);
                p.head.pitch-=.09;
            }
            if (name==='idle' || seated(name)) {
                p.tail.wave+=.58*(name==='idle' ? bump(t,.15,.145) : bump(t,.54,.33));
                p.tail.phase=TAU*t*4;
                p.head.yaw-=.31*bump(t,name==='idle' ? .2 : .72,.19);
            }
        },
    });

    // Alternate anatomies plug into the same signed distance field. Part IDs
    // are shared by the contour, occlusion, light and expression passes.
    function buildForm(m,p,t) {
        const groups=[];
        const axes=[t.V(1,0,0),t.V(0,1,0),t.V(0,0,1)].map(v=>t.dir(m,v));
        const ball=(p,r)=>({p,r});
        const local=(v,r)=>({p:t.at(m,v.x,v.y,v.z),r,axes});
        const cranial=(x,y,z,r)=>({p:t.hp(m,x,y,z),r,free:true});
        const group=(part,...list)=>groups.push({part,list});
        group(t.SKULL,{p:m.head,r:t.DIM.skull,free:true});
        const sideParts=side=>side===1 ?
            {front:1,rear:3,ear:t.EARL,arm:p.legFL,foot:p.legBL,joint:p.earL} :
            {front:2,rear:4,ear:t.EARR,arm:p.legFR,foot:p.legBR,joint:p.earR};
        return {groups,axes,ball,local,cranial,group,sideParts};
    }
    function articulation(p) {
        // Reduce posture corrections in a tumble. The original roll and
        // landing clips already pivot the head and legs around the ground.
        return (1-ss(0,22,p.root.pivotY))*(1-ss(.2,1.24,abs(CatPose.wrap(p.root.roll))))*
            (1-ss(.1,1,abs(CatPose.wrap(p.root.pitch))));
    }
    function sitting(p) { return ss(8,18,p.chest.y-p.pelvis.y); }
    function curled(p) { return 1-ss(15,36,p.head.y); }
    // Keep the thick base trailing off the hips even when both forelimbs
    // reach up. Retain the lateral tail wave, ground curl and aerial roll.
    function trailingTail(p) {
        const tail=p.tail;
        const grounded=articulation(p)*tail.ground;
        tail.lift=mix(tail.lift,-.39+.09*sin(tail.lift),grounded);
        tail.curlUp=mix(tail.curlUp,.18+.14*sin(tail.curlUp),grounded);
        return p;
    }

    function bird(penguin) {
        const beak=penguin ? puff(0,-5.3,21.4,7.4,4.6,8.3) : puff(0,-5,21,11.9,4.4,10.7);
        const form=(m,p,t)=>{
            const {groups,local,cranial,group,sideParts}=buildForm(m,p,t);
            const center=t.lerpV(p.pelvis,p.chest,.42);
            const w=penguin ? 20 : 19.8;
            const r=penguin ? [w,25,18.4] : [w,18.8,23];
            const body=local(center,r);
            m.belly=body;
            m.flippers={};
            group(t.BODY,body,local(p.chest,[16,17,15]));
            const tail=t.add(center,t.V(0,penguin ? -9 : 4,penguin ? -17 : -22));
            group(t.TAIL,local(t.lerpV(center,tail,.57),[11,8,10]),local(tail,[6.2,5.4,6]));
            const gap=3.5*p.mouth.open;
            group(t.SKULL,cranial(0,beak.y+gap*.48,beak.z,beak.r));
            group(t.SKULL,cranial(0,beak.y-2.6-gap,beak.z-.8,
                [beak.r[0]*.86,3.2,beak.r[2]*.94]));
            if (!penguin) group(t.SKULL,cranial(-1,18,-5,[6,5,6]),cranial(-5,23,-4,[2.8,2.6,3]));
            for(const side of [-1,1]) {
                const {front,rear,foot,arm}=sideParts(side);
                const forward=ss(13,34,arm.z);
                const start=t.add(center,t.V(side*(16-3*forward),7-5*forward,8*forward));
                const wrist=contact(m,p,arm,4);
                const elbow=t.lerpV(start,wrist,.46);
                elbow.x+=side*4.4;
                elbow.y+=p.eyes.dizzy*3;
                group(front,local(start,[6.1,8.4,8]),local(t.lerpV(start,elbow,.55),[6.1,8,8]),
                    local(elbow,[5.76,7.3,8.8]),local(t.lerpV(elbow,wrist,.46),[4.8,6.1,6.8]),
                    local(wrist,penguin ? [3.9,4.6,4.6] : [4,4.7,6]));
                const heel=contact(m,p,t.add(foot,t.V(0,3.6,0)),3.6);
                const ankle=t.add(center,t.V(side*8,-11,1));
                group(rear,local(ankle,[4,4,4]),local(t.lerpV(ankle,heel,.53),[3.65,3.6,4]),
                    local(heel,[5,3.4,5]));
                const web=t.add(heel,t.V(side*1.2,0,5));
                m.flippers[side]={heel,web};
                group(rear,local(heel,[4.9,3.2,5]),local(web,[7.3,3.05,5.4]));
                for (const j of [-1,0,1]) {
                    const tip=t.add(heel,t.V(side*2+j*6,0,13.6-abs(j)*2.3));
                    group(rear,local(web,[4,3.2,4]),local(tip,[2.54,2.75,3.1]));
                }
            }
            return groups;
        };
        function motion(p,name,t,moving,run) {
            const phase=t*TAU, stride=sin(phase), step=cos(phase);
            const sit=sitting(p), rest=curled(p), flutter=p.fx.hearts || p.fx.meow;
            const tilt=(penguin ? .145 : .094)*stride;
            if (moving) {
                p.head.roll+=tilt;
                p.head.x+=stride*(penguin ? 5.5 : 3.1);
                p.chest.x+=stride*2.7;
                p.pelvis.x+=stride*2;
                p.head.pitch+=.065*sin(2*phase);
                p.head.z+=2.5*cos(phase*2);
            }
            for (const side of [1,-1]) {
                const foot=side===1 ? p.legBL : p.legBR;
                const arm=side===1 ? p.legFL : p.legFR;
                if(moving) {
                    const lift=max(0,step*side);
                    foot.y=lift*(run ? 10 : 6.5);
                    foot.z=2+stride*side*(run ? 13 : 9);
                    foot.x=side*(9.5+lift*1.9);
                } else {
                    foot.z=foot.z*.26+5+sit*4;
                    foot.x=side*(9+1.4*sit);
                    foot.y*=.42;
                }
                const flap=name==='wake' ? bump(t,.57,.27)*(.65+.35*cos(phase*6)) : 0;
                const wing=(moving ? (run ? 1 : .32)*(.5+.5*sin(2*phase)) : 0)+flap
                    +flutter*(.55+.45*sin(10*phase))+.1*p.spinner.alpha;
                const out=20+wing*14, sweep=(moving ? stride*side*7 : 0);
                const swat=(name.startsWith('paw') || name==='stretch') ?
                    ss(20,38,arm.z)+ss(9,26,arm.y) : 0;
                const weight=clamp(swat);
                arm.x=mix(side*out,arm.x,weight);
                arm.z=mix((penguin ? 4 : -14)+sweep+sit*5,arm.z,weight);
                arm.y=mix((penguin ? 12 : 19)+wing*14-7*rest-3*sit,arm.y,weight);
            }
            if (name==='idle' || name==='sit') {
                const lift=bump(t,.16,.15);
                if (penguin) {
                    // Balance over the planted foot and wave a single flipper.
                    const wave=sin(phase*7);
                    p.head.roll-=.18*lift;
                    p.chest.x-=2*lift;
                    p.legFL.x+=(19+4*wave)*lift;
                    p.legFL.y+=(34-5*wave)*lift;
                    p.legFL.z-=6*lift;
                } else {
                    // Turn the bill towards one wing and preen twice.
                    const peck=bump(t,.14,.052)+bump(t,.225,.051);
                    p.head.yaw+=(name==='sit' ? .24 : 1.05)*lift;
                    p.head.pitch+=.32*lift+.24*peck;
                    p.head.y-=5*lift+2*peck;
                    p.eyes.open*=1-.95*peck;
                    p.legFL.z+=(name==='sit' ? 16 : 21)*lift;
                    p.legFL.y+=(name==='sit' ? 8 : 14)*lift;
                }
            }
        }
        function adapt(p) {
            const sit=sitting(p), rest=curled(p), upright=articulation(p);
            p.pelvis.z=mix(p.pelvis.z,-5+sit*3,upright);
            p.chest.z=mix(p.chest.z,penguin ? 2 : 4,upright);
            p.pelvis.y=mix(p.pelvis.y,(penguin ? 25 : 21)-sit*5-rest*8+.22*(p.pelvis.y-25),upright);
            p.chest.y=mix(p.chest.y,(penguin ? 36 : 29)-sit*4-rest*11+.48*(p.chest.y-29),upright);
            p.head.y+=((penguin ? 6 : 0)-sit*13+rest*15)*upright;
            p.head.z-=upright*((penguin ? 14 : 8)-sit*8-rest*12);
            p.head.pitch-=rest*.15;
            // Lean from the hips before a tap. The controller's target can
            // be a full cat-length ahead when carrying the ball.
            const reach=upright*ss(21,40,max(p.legFL.z,p.legFR.z));
            p.pelvis.z+=10*reach;
            p.chest.z+=17*reach;
            p.head.z+=9*reach;
            p.chest.y-=8*reach;
            p.pelvis.y-=4*reach;
            const {x,y,z}=middle(p,.42);
            const fall=toppling(p), roll=rolling(p);
            for (const side of [-1,1]) {
                const {arm,foot}=limbs(p,side);
                // Wings flank the belly. The broad, short webbed feet kick
                // out of phase under it, instead of trailing the tail.
                const kick=side*sin(4*p.eyes.phase);
                tuckTo(arm,fall,x+side*(penguin ? 28 : 30),y-(penguin ? 9 : 4)+2*kick,
                    z-(penguin ? 1 : 9));
                tuckTo(foot,fall,x+side*11,y-(penguin ? 25 : 22)+2*kick,z-13+2*kick);
                tuckTo(arm,roll,x+side*18,y-8,z+3);
                tuckTo(foot,roll,x+side*9,y-16,z-6);
                arm.y=max(arm.y,3.5*(1-fall)+fall*(y-17));
                cap(arm,x+side*(16-3*reach),y+7-5*reach,z+8*reach,penguin ? 31 : 29);
                cap(foot,x+side*8,y-11,z+1,penguin ? 23 : 20,upright);
            }
            return p;
        }
        return {motion,adapt,form,muzzle:beak,ears:tucked,tail:[4,1,1],body:stocky,
            gait:{swish:0,bounce:penguin ? 2.8 : 3.2,nod:.06,tilt:penguin ? .14 : -.13,
                raise:penguin ? 51 : 46,narrow:.09},
            dim:{eyeEl:.14,eyeAz:.53,eyeR:5.6,spinEl:1.12}};
    }
    add('duck',{...bird(false),fur:'#FFD14F',skull:[25.5,22,22.6],head:.92,word:'QUACK',
        nose:'#B85629',eye:'#FFF7D9',muzzleColor:'#F68A28',sleepOffset:3});
    add('penguin',{...bird(true),fur:'#273753',skull:[26,23,21],head:.91,word:'PEEP',
        nose:'#AE5329',eye:'#FFE2A1',muzzleColor:'#FFAF37',light:cool,sleepOffset:2});

    // Retarget the final, blended pose: the live controller plants feet
    // and adjusts reach *after* sampling the clip. A fall tips sideways,
    // while the wheel rolls around a raised pivot for the entire cycle.
    function toppling(p) { return ss(.23,1.12,abs(CatPose.wrap(p.root.roll))); }
    function rolling(p) { return ss(0,22,p.root.pivotY); }
    function middle(p,t) {
        const a=p.pelvis, b=p.chest;
        return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t)};
    }
    function limbs(p,side) {
        const f=side>0 ? 'legFL' : 'legFR', b=side>0 ? 'legBL' : 'legBR';
        const arm=p[f]={...p[f]}, foot=p[b]={...p[b]};
        return {arm,foot};
    }
    function tuckTo(q,w,x,y,z) {
        q.x=mix(q.x,x,w);
        q.y=mix(q.y,y,w);
        q.z=mix(q.z,z,w);
    }
    function cap(q,x,y,z,reach,planted=0) {
        const span=Math.hypot(q.x-x,q.y-y,q.z-z);
        if (span<=reach) return;
        // Shorten the stride in the floor plane for a planted foot.
        const height=q.y;
        tuckTo(q,1-reach/span,x,y,z);
        q.y=mix(q.y,height,planted);
    }
    // During a sideways fall the lower limb braces against the floor.
    // Project the contact back to the body's axes before bending the elbow.
    function contact(m,p,q,radius) {
        if (!p.root.roll) return q;
        const frame=m._.F;
        const depth=p.root.y+radius-frame.pt(q).y;
        if (depth<=0) return q;
        const {roll,pitch}=p.root;
        return {x:q.x+depth*sin(roll)*cos(pitch)/frame.kx,
            y:q.y+depth*cos(roll)*cos(pitch)/frame.sq,z:q.z-depth*sin(pitch)/frame.kx};
    }

    function frogMotion(p,name,t,moving,run) {
        if (name==='idle' || name==='sit' || name==='meow') {
            // A short double gulp lifts the chin above the forefeet.
            const gulp=bump(t,.12,.08)+.76*bump(t,.26,.09);
            p.head.pitch-=.24*gulp;
            p.head.y+=3.4*gulp;
            p.chest.y+=2.5*gulp;
        }
        if (!moving) return;
        const cycle=t*(run ? 1 : 2)%1;
        const air=clamp((cycle-.16)/.63), spring=sin(PI*air);
        const h=spring*spring, launch=sin(TAU*air);
        const height=h*(run ? 16 : 7);
        p.root.y=height;
        const crouch=bump(cycle,.095,.095)+.72*bump(cycle,.87,.115);
        p.root.squash=.96+.12*h-.12*crouch;
        p.shadow.scale=1-height*.014;
        p.shadow.alpha=1-height*.022;
        p.pelvis.y=26+4*h-3*crouch; p.pelvis.z=-10;
        p.chest.y=28+3*h-2*crouch; p.chest.z=9;
        p.head.y=48+3*h-3*crouch; p.head.z=18;
        p.head.pitch-=.18*launch;
        for(const side of [-1,1]){
            const front=side===1 ? p.legFL : p.legFR, rear=side===1 ? p.legBL : p.legBR;
            Object.assign(front,{x:side*(12+3*h),y:h*4,z:18+10*h-3*launch});
            Object.assign(rear,{x:side*(19-5*h),y:h*3,z:-8-21*h-5*launch});
        }
    }
    function amphibianPose(p,frog) {
        const fall=toppling(p), roll=rolling(p);
        const {chest,pelvis,head}=p;
        const upright=articulation(p);
        // The low swimmer follows its hands along the ground. A jumping
        // frog, by contrast, keeps its haunches high until it lands.
        const reach=upright*ss(30,42,max(p.legFL.z,p.legFR.z))*ss(0,6,pelvis.y-chest.y);
        chest.z+=reach*(frog ? 6 : 9);
        head.z+=reach*(frog ? 1 : -2);
        pelvis.y=mix(pelvis.y,min(pelvis.y,frog ? 21 : 17),upright);
        chest.y=mix(chest.y,max(chest.y,frog ? 14 : 12),upright);
        if (!frog) {
            const tail=p.tail;
            head.y+=6*reach;
            tail.lift=mix(-.27+.04*sin(tail.lift),tail.lift,roll);
            tail.curlUp=mix(.12+.07*sin(tail.curlUp),tail.curlUp,roll);
            tail.side*=1-.38*ss(.5,2,abs(tail.side));
            tail.curlSide*=1-.43*ss(.6,2.3,abs(tail.curlSide));
        }
        for (const side of [-1,1]) {
            const {arm,foot}=limbs(p,side);
            const twitch=side*sin(5*p.eyes.phase);
            // Draw hands in against the chest and fold the back legs to
            // either side of the belly. Keep a small residual toe kick.
            tuckTo(arm,fall,chest.x+side*(frog ? 16 : 17),chest.y-(frog ? 23 : 20)+twitch,chest.z-3);
            tuckTo(foot,fall,pelvis.x+side*(frog ? 22 : 15),pelvis.y-(frog ? 19 : 17)-twitch,
                pelvis.z+(frog ? 3 : -4)+2*twitch);
            tuckTo(arm,roll,chest.x+side*9,chest.y-16,chest.z+2);
            tuckTo(foot,roll,pelvis.x+side*(frog ? 16 : 10),pelvis.y-11,pelvis.z+4);
            cap(arm,chest.x+side*9,chest.y-2,chest.z,frog ? 23 : 20,upright);
            cap(foot,pelvis.x+side*9,pelvis.y-2,pelvis.z,frog ? 29 : 17,upright);
        }
        return p;
    }
    function amphibian(frog) {
        return (m,p,t)=>{
            const {groups,ball,local,cranial,group,sideParts}=buildForm(m,p,t);
            m.pads={};
            group(t.BODY,ball(m.pelvis,frog ? 16.5 : 13),ball(m.spine,frog ? 16 : 12),
                ball(m.chest,frog ? 15.5 : 13),ball(m.neck,12));
            if (!frog) {
                m.gills=[];
                const tail=m.tail.map((q,i)=>{
                    const u=i/(m.tail.length-1);
                    const forward=t.nrm(t.sub(m.tail[min(i+1,m.tail.length-1)],m.tail[max(0,i-1)]));
                    const lateral=t.nrm(t.cross(t.dir(m,t.V(0,1,0)),forward),t.V(1,0,0));
                    const r=max(2,8-6*u);
                    return {p:q,axes:[lateral,t.cross(forward,lateral),forward],
                        r:[r,r+4.7*sin(u*PI),5.5]};
                });
                group(t.TAIL,...tail);
            }
            const spreadWeight=articulation(p);
            for(const side of [-1,1]){
                const {front,rear,ear,arm,foot,joint}=sideParts(side);
                if (frog) {
                    group(ear,{p:side>0 ? m.earL.tip : m.earR.tip,r:[11.7,11.6,10.2],free:true});
                    const haunch=t.add(p.pelvis,t.V(side*15,1,4));
                    const heel=contact(m,p,t.add(foot,t.V(0,5,-4)),5);
                    group(rear,local(haunch,[10.5,11.5,12.7]),local(heel,[6,5,8]));
                } else {
                    for(let j=-1;j<=1;j++){
                        // Three stalks on each side with paired branches.
                        const {length,branch}=axolotlGill(side,joint,j,cranial);
                        const base=branch(0), tip=branch(length);
                        m.gills.push({side,base:base.p,tip:tip.p});
                        group(ear,base,branch(length*.51),branch(length*.8),tip);
                        for(const h of [-1,1]) for(const u of [length*.41,length*.67]) {
                            group(ear,branch(u),branch(u+5.2,5.6*h,1.56));
                        }
                    }
                }
                for (const [part,target,base] of [[front,arm,p.chest],[rear,foot,p.pelvis]]) {
                    const root=t.add(base,t.V(side*9,-2,0));
                    const spread=(1-ss(6,17,target.y)-ss(28,40,target.z))*spreadWeight;
                    const wrist=contact(m,p,t.add(target,t.V(side*(frog ? 1.5 : 6.6)*max(0,spread),3.8,1)),4);
                    m.pads[part]=t.at(m,wrist.x,wrist.y,wrist.z);
                    const elbow=t.lerpV(root,wrist,.52);
                    elbow.x+=side*(frog ? 5 : 7);
                    elbow.z+=part===front ? -4 : -7;
                    group(part,local(root,[5.7,5.2,5.4]),local(elbow,[4.2,4.2,4.5]),local(wrist,[4.7,3.6,5]));
                    for(const j of [-1,0,1]) {
                        const tip=t.add(wrist,t.V(j*6.3+side*1.5,0,9.2-2.9*abs(j)));
                        const r=frog ? 2.66 : 2.26;
                        const mid=t.lerpV(wrist,tip,.62);
                        group(part,local(wrist,[2.6,2.7,3]),local(mid,[1.6,1.8,1.6]),local(tip,[r,r,r]));
                    }
                }
            }
            return groups;
        };
    }
    add('frog',{
        fur:'#79BF57',skull:[30.2,18,22],head:.9,tail:[3,2,1],body:low,nose:'#305336',
        word:'RIBBIT',eye:'#FFF3B4',lid:'#1E3825',form:amphibian(true),
        ears:round(15.4,12,11.7,8),raisedEyes:true,
        light:{...warm,shade:[116,164,107],glow:[219,255,175]},
        gait:{lower:10,neck:-7,height:-5,swish:0,nod:.07,pillow:5,raise:35,narrow:.21,forward:22},
        motion:frogMotion,adapt:p=>amphibianPose(p,true),
    });
    add('axolotl',{
        fur:'#FFACC1',skull:[29.5,20,21.5],head:.89,tail:[48,8,2.3],body:low,nose:'#752B4C',
        word:'PEEP',eye:'#FFF7F4',pupil:'#401C3D',lid:'#682047',form:amphibian(false),light:pink,
        ears:ear([[44,4,-8,4,4,4],[20,2,-2,5,5,4]]),dim:{eyeAz:.61,eyeEl:.08,eyeR:4.8},
        adapt:p=>amphibianPose(p,false),
        length:2,gait:{lower:12,neck:-10,height:-7,swish:.75,sniff:3.2,
            pace:.72,bounce:1.4,nod:.049,pillow:4,flick:.26,raise:30,narrow:.28,forward:24},
        motion(p,name,t,moving) {
            const w=TAU*t*(moving ? 1 : 2);
            const fan=(name==='idle'||name==='sit'||name==='wake') ? bump(t,.15,.13) : 0;
            p.earL.pitch+=.32*sin(w)+.63*fan;
            p.earR.pitch+=.32*sin(w-.55)+.48*fan;
            p.earL.splay+=.45*fan;
            p.earR.splay+=.45*fan;
            p.head.roll+=.14*fan;
            p.head.pitch-=.15*fan;
            // One travelling wave follows the spine into the fin. Use an
            // absolute phase because the inherited run winds backwards.
            p.tail.phase=w;
            p.tail.wave=moving ? .53 : .13;
            // Curl the seated fin back along the flank, keeping its wide
            // tip inside the narrow seated preview through the whole wave.
            if (name==='sit' || name==='loading') p.tail.curlSide-=1.1;
            // A tap or sprint can also extend both arms. Only the actual
            // stretch should blend into this resting curve.
            if (name==='stretch') {
                p.tail.side=-.53+.46*p.tail.side;
                p.tail.curlSide=-.45+.54*p.tail.curlSide;
            }
            if (moving) {
                p.pelvis.x+=3*sin(w);
                p.chest.x-=2.7*sin(w);
                p.head.yaw-=.16*sin(w);
                p.tail.side=.19*sin(w+.45);
                p.tail.curlSide=.29*sin(w-.9);
            }
        },
    });

    function hermit(m,p,t) {
        const {groups,ball,local,cranial,group,sideParts}=buildForm(m,p,t);
        const parts=hermitShell.map(([x,y,z,...r])=>local(t.add(p.pelvis,t.V(x,y,z)),r));
        m.house=parts[0];
        group(t.TAIL,...parts);
        group(t.BODY,ball(m.pelvis,13.5),ball(m.chest,14.3),ball(m.neck,11.7));
        const fold=max(toppling(p),rolling(p));
        for(const side of [-1,1]) {
            const {rear,front,arm,foot,ear,joint}=sideParts(side);
            const center=side===1 ? m.earL.tip : m.earR.tip;
            group(ear,cranial(side*9,5,5,3),ball(center,3.1));
            group(ear,ball(center,7.7));
            const step=clamp((foot.z+17)/10,-1,1);
            for(let i=0;i<3;i++){
                const phase=step*(i===1 ? -1 : 1);
                const hip=t.lerpV(p.chest,p.pelvis,.36*i);
                const end=t.add(hip,t.V(side*(17.2+5.8*i+phase*1.7),0,1+phase*2.1-i*3));
                end.y=2.4+max(phase,0)*3.7;
                tuckTo(end,fold,hip.x+side*(14+3*i),hip.y-7+phase*2,hip.z+5-i);
                const knee=t.add(end,t.V(-side*4,(9+i)*(1-.66*fold),-1));
                const mid=t.lerpV(hip,knee,.57);
                group(rear,local(hip,[4,5,4]),local(mid,[4.2,4.3,4.3]),local(knee,[3.6,4,3.8]),
                    local(t.lerpV(knee,end,.56),[2.7,3.2,3]),local(end,[1.95,2.5,2.4]));
            }
            const swat=max(ss(27,39,arm.z),fold*.81);
            const wrist=contact(m,p,t.V(arm.x,arm.y+7.4,arm.z),7);
            const size=side===1 ? 1.04 : .88;
            const claw=t.add(wrist,t.V(0,0,1));
            const elbow=t.add(t.lerpV(p.chest,wrist,.66),t.V(0,-6,1));
            group(front,local(p.chest,[4.8,5,5]),local(t.lerpV(p.chest,elbow,.4),[4.6,4.6,5]),
                local(t.lerpV(p.chest,elbow,.71),[4.6,4.6,5]),local(elbow,[4.3,4,5]),
                local(t.lerpV(elbow,wrist,.43),[5.1,5.2,5.4]),
                local(wrist,[9.7*size,7.8*size,7.6*size]));
            const split=(7.9-2.4*swat+joint.splay*2.5)*size;
            for (const j of [-1,1]) {
                const thumb=t.add(claw,t.V(split*j,5,0));
                const tip=t.add(claw,t.V((split-2.1)*j,(17+j*side*1.7)*size*(1-swat*.82),3+swat*5));
                group(front,local(thumb,[4.45*size,5,5.4]),
                    local(t.lerpV(thumb,tip,.5),[3.8*size,4,4.4]),local(tip,[2.1,2.6,2.85]));
            }
        }
        return groups;
    }
    add('hermitCrab',{
        fur:'#F77A53',skull:[19.6,12.3,14.3],head:.91,tail:[6,2,1],body:low,word:'PEEP',
        raisedEyes:true,eye:'#FFF4DB',nose:'#55262A',form:hermit,scale:.98,sleepOffset:17,
        ears:ear([[11,18,7,7.5,7.5,7.5],[9,5,5,3,3,3]],.46),
        gait:{lower:12,neck:-12,swish:0,height:-10,bounce:1.1,rock:.083,pillow:2,
            raise:29,narrow:.11,forward:26},
        motion(p,name,t,moving,run) {
            const beat=TAU*t*(moving ? 2 : 1);
            const tuck=curled(p);
            // Peek over the pincers, then uncurl the larger claw first.
            const shy=(name==='idle'||name==='sit') ? bump(t,.13,.12) : 0;
            p.head.y-=4*shy;
            p.head.pitch+=.21*shy;
            for(const side of [-1,1]) {
                const arm=side>0 ? p.legFL : p.legFR, foot=side>0 ? p.legBL : p.legBR;
                const eye=side>0 ? p.earL : p.earR;
                const swing=side*sin(beat);
                const reach=(name.startsWith('paw') || name==='stretch') ?
                    clamp(ss(20,39,arm.z)+ss(8,24,arm.y)) : 0;
                const blend=articulation(p)*(1-reach);
                arm.x=mix(arm.x,side*(30+1.8*cos(beat)-tuck*7),blend);
                arm.y=mix(arm.y,10+(moving ? 3.5 : 1.4)*swing-tuck*8+p.fx.meow*6,blend);
                arm.z=mix(arm.z,23+(moving ? 3.6 : 1.4)*swing-tuck*4,blend);
                arm.x-=side*10*shy;
                arm.y+=2*shy;
                if (side===1 && (name==='idle'||name==='sit')) arm.y+=10*bump(t,.28,.08);
                foot.z=mix(foot.z,-17+(moving ? (run ? 10 : 8)*swing : 0),articulation(p));
                eye.splay+=.26*side*sin(beat*2);
                eye.pitch+=.21*side*cos(beat);
            }
        },
        adapt(p){
            // Tuck stalks and cheeks towards the shell while sleeping.
            const tuck=curled(p), w=articulation(p);
            p.pelvis.z=mix(p.pelvis.z,-8+3*tuck,w);
            p.pelvis.y=mix(p.pelvis.y,14+.21*(p.pelvis.y-14),w);
            p.chest.z=mix(p.chest.z,9-tuck*3,w);
            const hide=(1-ss(17,27,max(p.legFL.x,-p.legFR.x)))*(1-ss(24,33,max(p.legFL.z,p.legFR.z)));
            p.head.z=mix(p.head.z,21-tuck*4-7*hide+.18*(p.head.z-20),w);
            p.head.y+=tuck*4;
            p.head.yaw*=.68;
            p.chest.y=max(12,p.chest.y);
            // The shell, rather than the spine, bears the crab's weight.
            // Rock onto its side, closing the claws around the face. For a
            // wheel roll keep the whorl centred on the rotation axis.
            const fall=toppling(p), roll=rolling(p);
            const curledUp=max(fall,roll);
            const {pelvis,chest}=p;
            p.root={...p.root,
                roll:p.root.roll*(1-.38*fall),
                y:p.root.y*(1-.77*fall),
                pivotY:mix(p.root.pivotY,25,curledUp)};
            tuckTo(pelvis,fall,0,14,-7);
            tuckTo(chest,fall,0,18,11);
            p.head.x*=1-.69*fall;
            tuckTo(pelvis,roll,0,14,-2);
            tuckTo(chest,roll,0,20,7);
            for (const side of [-1,1]) {
                const {arm,foot}=limbs(p,side);
                const twitch=side*sin(4*p.eyes.phase);
                tuckTo(arm,fall,side*20,chest.y-14+2*twitch,chest.z+12);
                tuckTo(arm,roll,side*14,chest.y-8,chest.z+5);
                tuckTo(foot,curledUp,side*17,pelvis.y-8,-17+2*twitch);
                cap(arm,chest.x+side*6,chest.y-4,chest.z+3,31);
            }
            return p;
        },
    });

    // A tiny hamster wearing a sesame roll. Separate bun and filling planes
    // keep the lettuce behind the paws and below the chin in every direction.
    function burger(m,p,t) {
        const {groups,ball,local,cranial,group,sideParts}=buildForm(m,p,t);
        const center=t.lerpV(p.pelvis,p.chest,.49);
        const bun=local(center,[23.5,17.6,23.5]);
        m.belly=bun;
        group(t.BODY,bun,ball(m.neck,12));
        group(t.TAIL,cranial(0,13,-5,[29,14.5,23.5]));
        for(const side of [-1,1]) {
            const {front,rear,ear,arm,foot}=sideParts(side);
            group(ear,cranial(side*22,14,6,[8,8.6,6.9]));
            const paw=contact(m,p,t.add(arm,t.V(0,4,0)),5);
            const heel=contact(m,p,t.add(foot,t.V(0,4,4)),5);
            group(front,local(t.add(center,t.V(side*15,3,7)),[6,7,6]),local(paw,[5.9,5.6,6.3]));
            group(rear,local(t.add(center,t.V(side*11,-3,-5)),[8,8,9]),local(heel,[6.5,4.8,7.6]));
        }
        return groups;
    }
    add('burgerHamster',{
        fur:'#EFB263',skull:[28,21,21.6],head:.91,tail:[5,2,1],body:stocky,word:'PEEP',
        eye:'#FFF5DC',earInner:'#ED9189',nose:'#CB6365',ears:round(22,14,8,6),form:burger,
        muzzleColor:'#FFF1D1',dim:{eyeAz:.48,eyeEl:.05,eyeR:5.53,spinEl:.835,spinR:5.5},
        gait:{lower:7,neck:-4,height:-8,bounce:2.3,pace:.55,rock:.14,swish:0,pillow:7,tilt:.12,
            raise:40,narrow:.29,forward:21},
        adapt(p) {
            const w=articulation(p);
            p.pelvis.z*=1-w*.65;
            p.chest.z*=1-w*.54;
            p.head.z*=1-w*.52;
            p.head.y+=w*2;
            const reach=w*ss(27,42,max(p.legFL.z,p.legFR.z))*ss(-2,5,p.pelvis.y-p.chest.y);
            p.pelvis.z+=7*reach;
            p.chest.z+=16*reach;
            p.head.z+=9*reach;
            const {x,y,z}=middle(p,.49);
            const fall=toppling(p), roll=rolling(p);
            for (const side of [-1,1]) {
                const {arm,foot}=limbs(p,side);
                // Tiny paws sit on the edge of the bun. Curl the fingers
                // towards the filling and keep both heels below the seam.
                const wiggle=side*sin(6*p.eyes.phase);
                tuckTo(arm,fall,x+side*15,y-18+wiggle,z+9);
                tuckTo(foot,fall,x+side*11,y-22-wiggle,z-13);
                tuckTo(arm,roll,x+side*13,y-15,z+10);
                tuckTo(foot,roll,x+side*9,y-17,z-12);
                cap(arm,x+side*14,y-7,z+10,18,w);
                cap(foot,x+side*10,y-9,z-10,15,w);
            }
            return p;
        },
        motion(p,name,t,moving) {
            const hold=ss(7,19,p.chest.y-p.pelvis.y)*(1-ss(5,17,max(p.legFL.y,p.legFR.y)));
            const nibble=(name==='idle'||name==='sit') ? bump(t,.16,.15) : 0;
            const chew=cos(t*TAU*10);
            p.head.pitch+=nibble*(.16+.07*chew);
            p.head.y-=nibble*(2.5+1.2*chew);
            for(const side of [-1,1]) {
                const paw=side===1 ? p.legFL : p.legFR;
                paw.y+=hold*(17+1.4*cos(t*TAU*7));
                paw.x+=side*(3+hold*2);
                paw.z+=hold*6;
                tuckTo(paw,nibble,side*9,22-1.7*chew,26);
            }
            if (moving) p.head.roll+=.05*cos(t*TAU);
        },
    });
}
