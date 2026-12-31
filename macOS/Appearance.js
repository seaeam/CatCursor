'use strict';

// Both the desktop and the preferences window use the same model-space markings.
// Keep separate JS contexts so scrubbing a preview cannot reset the live controller.
const appearance = (() => {
    const rig = CatRig;
    const coats = rig.COATS;
    const defaults = new Map();
    let shaded = true;

    function spot(ctx, x, y, rx, ry, color, alpha = 1, angle = 0) {
        ctx.save();
        ctx.globalAlpha *= alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, angle, 0, 2 * Math.PI);
        ctx.fill();
        ctx.restore();
    }

    // A marking has an opaque interior. Only feather its edge, keeping the
    // transparent stop the same colour so it cannot leave a grey halo.
    function patch(ctx,x,y,rx,ry,color,angle=0,feather=.26) {
        if (!shaded) return spot(ctx,x,y,rx,ry,color,1,angle);
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(angle);
        ctx.scale(rx,ry);
        const ramp=ctx.createRadialGradient(0,0,0,0,0,1);
        const rgb=parseInt(color.slice(1),16);
        ramp.addColorStop(1-feather,color);
        ramp.addColorStop(1,`rgba(${rgb>>16},${rgb>>8&255},${rgb&255},0)`);
        ctx.fillStyle=ramp;
        ctx.fillRect(-1,-1,2,2);
        ctx.restore();
    }

    // Identify the nearest piece of the rig wherever two projected surfaces
    // overlap. A centre-point depth test cannot tell which half of a paw is
    // behind an ear. Keep the distance fields intact for the outline pass.
    let ownership = new Int8Array(0);
    let contour = new Float32Array(0);
    function visibility(tools) {
        const {field,gw,gh,gx,gy,gs}=tools.grid();
        const count=gw*gh;
        if (count > ownership.length) {
            ownership=new Int8Array(count+2048);
            contour=new Float32Array(ownership.length);
        }
        if (rig.kernels) return rig.kernels.visibility(ownership);
        ownership.fill(-1,0,count);
        for (let id=0;id<9;id++) {
            const surface=field[id];
            for (let k=0;k<count;k++) {
                if (surface[k]>.25) continue;
                if (ownership[k]===-1) ownership[k]=id;
                else if (ownership[k]>=0) ownership[k]=-2;
            }
        }
        for (let k=0;k<count;k++) {
            if (ownership[k]===-2) {
                // Fourth depthAt argument requests the part ID at this depth.
                ownership[k]=tools.depthAt(gx+k%gw*gs,gy+Math.floor(k/gw)*gs,0,true);
            }
        }
    }

    function mask(ctx,tools,id,visible=false,legs=0) {
        const {field,gw,gh}=tools.grid();
        let values=field[id];
        if (visible) {
            if (rig.kernels) rig.kernels.mask(ownership,contour,id,legs);
            else for (let i=0;i<gw*gh;i++) {
                let d=values[i];
                for (let j=1;j<=legs;j++) d=Math.min(d,field[j][i]);
                const covered=ownership[i]>=0 && ownership[i]!==id &&
                    !(ownership[i]>0 && ownership[i]<=legs);
                contour[i]=covered ? Math.max(1,d) : d;
            }
            values=contour;
        }
        tools.curves(ctx,tools.trace(values,.25,2));
        ctx.clip();
    }

    function markings(ctx,model,tools,coat,pose) {
        const {project,decal,add,V,dir,lerpV}=tools;
        const panda=coat.animal==='panda';
        const tail=model.tail.map(project);
        ctx.save();
        mask(ctx,tools,tools.TAIL,true);
        if (panda) {
            patterns.rings(ctx,model,tools,tail,4,shaded ? '#F8C48D' : '#F4B87D',shaded && '#E6A266');
            // Keep the end of the brush legible against the back when
            // it points towards the camera, including a custom coat.
            const tip=tail[tail.length-1], r=tools.DIM.tailR1;
            ctx.globalAlpha*=(shaded ? .43 : .26)*patterns.tipVisibility(tools,tip,r);
            patch(ctx,tip.x,tip.y,r+.38,r+.38,coat.rim,0,.56);
        } else {
            for (let i=8;i<tail.length;i++) {
                const a=tail[i-1], b=tail[i];
                ctx.save();
                ctx.globalAlpha*=patterns.tipVisibility(tools,b,model._.tr(i));
                patch(ctx,b.x,b.y,8,14,'#FFF2DE',Math.atan2(b.y-a.y,b.x-a.x),.4);
                ctx.restore();
            }
        }
        ctx.restore();

        // Trace the bib from the throat down the sternum using the body's
        // forward axis, never the animated feet (they swing across the chest).
        const facing = dir(model,V(0,0,1));
        const throat = project(add(model.neck,facing,8));
        const sternum = project(add(model.chest,facing,12));
        const hip = project(lerpV(model.pelvis,model.chest,.25));
        const visible = Math.max(0,Math.min(1,(facing.z+.25)*1.7));
        if (visible>0 && sternum.y>throat.y-4) {
            ctx.save();
            // A continuous coat across the seated thigh and forelegs. The
            // separate cuff gradients below still move with each paw.
            const seated=tools.smooth(pose.chest.y-pose.pelvis.y,7,18);
            const feetDown=Math.max(pose.legFL.y,pose.legFR.y)<6;
            mask(ctx,tools,tools.BODY,true,panda && shaded ? 4 : panda || feetDown ? 2 : 0);
            ctx.globalAlpha *= visible;
            const bib = panda ? '#351D1B' : '#FFF3E0';
            if (shaded && panda) {
                const slope=ctx.createLinearGradient(sternum.x,sternum.y+4,
                    sternum.x-facing.x*(19+10*seated),sternum.y-6-5*seated);
                slope.addColorStop(0,bib);
                slope.addColorStop(.12,bib);
                slope.addColorStop(1,'rgba(53,29,27,0)');
                ctx.fillStyle=slope;
                ctx.fillRect(-140,-160,280,310);
            } else if (shaded) {
                const dx=sternum.x-throat.x, dy=sternum.y-throat.y;
                patch(ctx,throat.x+dx*.55,throat.y+dy*.55,11,11+Math.hypot(dx,dy)*.55,
                    bib,Math.atan2(-dx,dy),.45);
            } else {
                const w = panda ? 22 : 12.5;
                const hem = panda ? Math.max(sternum.y+15,hip.y+16) : sternum.y+15;
                ctx.fillStyle=bib;
                ctx.beginPath();
                ctx.moveTo(throat.x-w,throat.y-9);
                ctx.lineTo(throat.x+w*.68,throat.y-9);
                ctx.bezierCurveTo(sternum.x+w,sternum.y-2,sternum.x+w,hem-5,
                                  sternum.x+(panda ? w*.65 : 2),hem);
                ctx.quadraticCurveTo(sternum.x,hem+5,sternum.x-(panda ? w : 5),hem-3);
                ctx.quadraticCurveTo(sternum.x-w,sternum.y,throat.x-w,throat.y-9);
                ctx.fill();
            }
            ctx.restore();
        }
        const legs = [model.legFL,model.legFR,model.legBL,model.legBR];
        for (const [i,leg] of legs.entries()) {
            const id=i+1, foot = project(leg.foot), hip=project(leg.hip);
            ctx.save();
            mask(ctx,tools,id,true);
            const shade = ctx.createLinearGradient(hip.x,hip.y,foot.x,foot.y);
            const ink = panda ? '#341C1A' : '#482620';
            const line = panda ? (i<2 ? .32 : .89) : .99;
            shade.addColorStop(Math.max(0,line-(shaded ? .5 : .08)), 'rgba(52,28,26,0)');
            shade.addColorStop(line,ink);
            ctx.fillStyle = shade;
            ctx.fillRect(-140,-160,280,310);
            ctx.restore();
        }
        // Occlude the bib with the head. Rotate the muzzle in the tangent
        // plane of the face, including when the pet is upside down.
        const right = project(model.headAxes.x);
        const roll = Math.atan2(right.y,right.x);
        ctx.save();
        mask(ctx,tools,tools.SKULL,true);
        for (const side of [-1,1]) {
            const cheek = decal(model,side*.87,-.33)(0,0);
            if (cheek.ok) {
                // Sweep the light fur out from the muzzle. A separate blurry
                // circle per cheek reads as two spots on a high density display.
                ctx.save();
                ctx.translate(cheek.u,cheek.v);
                ctx.rotate(roll);
                ctx.scale(side,1);
                const cream=ctx.createLinearGradient(0,-6,0,8);
                cream.addColorStop(0,'#FFF1DA');
                cream.addColorStop(1,'#F6D6AE');
                ctx.fillStyle=shaded ? cream : '#FFEDCF';
                ctx.beginPath();
                ctx.moveTo(-13,1);
                ctx.bezierCurveTo(-6,2,-3,-8,9,-5.6);
                ctx.bezierCurveTo(15,-3,10,6,-2,8.5);
                ctx.quadraticCurveTo(-11,8,-13,1);
                ctx.fill();
                ctx.restore();
            }
            const brow = decal(model,side*.43,.63)(0,0);
            if (panda && brow.ok) spot(ctx,brow.u,brow.v,4.15,2.87,'#FFF1D9',1,roll+.2*side);
        }
        const snout=decal(model,0,-.3)(0,0);
        if (snout.ok) {
            ctx.translate(snout.u,snout.v);
            ctx.rotate(roll);
            spot(ctx,0,0,8.2,6.1,'#FFE7CA');
            if (pose.mouth.open < .15) {
                spot(ctx,0,-1.9,2.4,1.55,'#291715');
                ctx.strokeStyle='#51302A';
                ctx.lineWidth=.72;
                ctx.beginPath();
                ctx.moveTo(-3,.25);
                ctx.quadraticCurveTo(-2,2.5,0,.6);
                ctx.quadraticCurveTo(2,2.5,3,.25);
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    function paint(ctx,model,pose,tools,{coat}) {
        const {project} = tools;
        const head=project(model.head), panda=coat.animal==='panda';
        const wild=panda || coat.animal==='fox';
        if (wild) {
            visibility(tools);
            markings(ctx,model,tools,coat,pose);
        }
        patterns.pads(ctx,model,pose,tools,{coat},
            coat.stripe ? '#884334' : wild ? '#E38F7F' : '#ED9DA4',wild);
        if (!wild && !shaded) return;
        const dark=coat.fur==='#131419';
        if (shaded && coat.stripe) {
            const nose=tools.decal(model,0,-.23)(0,0);
            if (nose.ok) {
                const axis=project(model.headAxes.x);
                ctx.save();
                mask(ctx,tools,tools.SKULL);
                ctx.translate(nose.u,nose.v);
                ctx.rotate(Math.atan2(axis.y,axis.x));
                patch(ctx,0,2.7,8.5,4.9,'#FFCD99',0,.68);
                spot(ctx,0,0,1.45,1,'#BD6054');
                ctx.restore();
            }
        }

        for (const [id,ear] of [[tools.EARL,model.earL],[tools.EARR,model.earR]]) {
            const top=project(ear.tip), base=project(ear.base);
            if (top.depth < head.depth-12 || model.headAxes.z.z<-.08) continue;
            const fox=coat.animal==='fox';
            ctx.save();
            mask(ctx,tools,id,fox || (panda && top.depth<head.depth-9));
            if (panda) {
                const side=model.headAxes.z.x;
                const axis=project(model.headAxes.x);
                ctx.translate(top.x,top.y);
                ctx.rotate(Math.atan2(axis.y,axis.x));
                ctx.scale(1-.38*side*side,1);
                // Keep both ear contours vector-sharp. Shade the bowl
                // inside its silhouette so the cream rim stays distinct.
                spot(ctx,0,0,9.25,9.25,'#FFE9C9');
                const bowl=ctx.createLinearGradient(0,-5,0,7);
                bowl.addColorStop(0,'#8F5141');
                bowl.addColorStop(.45,'#532921');
                bowl.addColorStop(1,'#351D19');
                spot(ctx,side*1.2,1.55,6.1,5.95,shaded ? bowl : '#45231D');
            } else if (shaded || fox) {
                if (fox) {
                    ctx.fillStyle=coat.fur;
                    ctx.fillRect(top.x-12,top.y-11,24,22);
                    patch(ctx,top.x,top.y,9,10,'#342121',0,.18);
                }
                ctx.save();
                ctx.translate(top.x,top.y);
                ctx.rotate(Math.atan2(top.x-base.x,base.y-top.y));
                const inner=ctx.createLinearGradient(0,0,0,18);
                inner.addColorStop(0,dark ? 'rgba(149,86,109,.62)' : 'rgba(255,200,181,.86)');
                inner.addColorStop(1,'rgba(235,153,151,0)');
                ctx.fillStyle=inner;
                ctx.beginPath();
                ctx.moveTo(-4,17);
                ctx.quadraticCurveTo(-1,.5,0,2);
                ctx.lineTo(5,17);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            }
            ctx.restore();
        }
    }

    // The pose's open value drives a curved lid. Halfway through the blink
    // there is still room for most of the iris. Fade to the lid colour only
    // as the projected top and bottom edges meet, including during smiles.
    function eyeRim(iris, lid, opening, smooth) {
        const t=smooth(opening,.04,.42);
        if (t===1 || iris===lid) return iris;
        if (!t) return lid;
        const a=parseInt(lid.slice(1),16), b=parseInt(iris.slice(1),16);
        const channel=shift=>Math.round(((a>>shift)&255)*(1-t)+((b>>shift)&255)*t);
        return 'rgb('+channel(16)+','+channel(8)+','+channel(0)+')';
    }

    // The rig supplies the same visible contour it strokes, and the eye's
    // tangent plane, including breed-specific tilt, aspect and head rotation.
    function paintEye(ctx, model, eyes, {project,smooth,DIM}, {at,outline,radius,opening,iris,lid,pupil}) {
        ctx.strokeStyle=eyeRim(iris,lid,opening,smooth);
        if (opening<=0 || (!pupil && !eyes.focus)) return;
        const visible=outline.filter(pt=>pt.ok);
        if (visible.length<6) return;
        ctx.beginPath();
        visible.forEach(({u,v},i)=>i ? ctx.lineTo(u,v) : ctx.moveTo(u,v));
        ctx.closePath();
        ctx.fillStyle=iris;
        ctx.fill();
        ctx.save();
        ctx.clip();

        // Let the lids travel over a round pupil. Keep tracking active during
        // the entire blink so neither pupil jumps back to centre on closing.
        let dx=0,dy=0;
        if (eyes.focus) {
            const axis=project(model.headAxes.x);
            const angle=Math.atan2(axis.y,axis.x), c=Math.cos(angle),s=Math.sin(angle);
            const {x,y}=eyes.focus;
            dx=(c*x-s*y)*1.56;
            dy=(s*x+c*y)*1.48;
        }
        const r=eyes.focus ? radius*.78 : radius-DIM.eyeW*.5;
        ctx.beginPath();
        for (let i=0;i<32;i++) {
            const angle=i*Math.PI/16;
            const pt=at(dx+Math.cos(angle)*r,dy+Math.sin(angle)*r);
            if (!i) ctx.moveTo(pt.u,pt.v);
            else ctx.lineTo(pt.u,pt.v);
        }
        ctx.closePath();
        ctx.fillStyle=pupil || '#050505';
        ctx.fill();
        if ((shaded || eyes.focus) && eyes.dizzy<=.1) {
            const light=smooth(eyes.open,.18,.78)*(1-smooth(eyes.happy,.1,.7));
            const shine=at(-1.6+dx,1.8+dy);
            if (light && shine.ok) spot(ctx,shine.u,shine.v,.96,1.36,'#FFFFFF',light*Math.min(1,shine.f*2));
        }
        ctx.restore();
    }

    // The stock breeds register their own bubble letters lazily. A newly
    // selected pet must also work if no dog, hamster or rabbit was drawn yet.
    function bubbleLetters(pose, {LETTERS}) {
        LETTERS.H ??= [7, [[0,0],[0,10]], [[7,0],[7,10]], [[0,5],[7,5]]];
        LETTERS.P ??= [7, [[0,10],[0,0],[4,0],[6.5,1],[7,3],[5,5],[0,5]]];
        LETTERS.U ??= rig.canine.LETTER.U;
        LETTERS.F ??= rig.canine.LETTER.F;
        return pose;
    }
    // Ear curves use the tip set by the skull builder. Prepare it before
    // solve() asks for the endpoints, not from the previously drawn frame.
    const rabbit=rig.ANIMALS.rabbit;
    const rabbitPose=rabbit.pose;
    rabbit.pose=(pose,tools)=>{
        const p=rabbitPose(pose,tools);
        const lift=Math.min(pose.legFL.y,pose.legFR.y);
        const hop=tools.smooth(lift,0,6)*(1-tools.smooth(lift,10,22));
        p.rab.tip += .4*hop*Math.sin(pose.tail.phase);
        rabbit.skull(p,tools);
        return p;
    };

    Object.assign(rig.ANIMALS.cat, {paint, paintEye});
    for (const [name, fur, rim] of [['panda', '#B54B2A', '#5E2719'], ['fox', '#DD6523', '#843511']]) {
        const panda = name === 'panda';
        rig.addAnimal(name, {
            head: panda ? .89 : .83,
            headPull: panda ? .8 : .87,
            body: {pelvis: panda ? [17,21] : [14,18], chest: panda ? [16,17] : [14,16]},
            paint, word: 'HUFF', earRim: false, sleepOffset: panda ? 10 : 4,
            pose:bubbleLetters,
            dim: {skull: panda ? [29, 22, 22] : [26, 20, 22], tailR0: panda ? 9 : 11, tailR1: panda ? 8.2 : 5.8, tailLen: panda ? 52 : 58},
            ...(panda && {ears: petEar([0, 1, 2].map(n =>
                [22.5-n,19-n*2,1,10.5,10.5,8.8]),.94)}),
            coats: {[name]: {...coats.orange, animal: name, fur, rim, stripe: null, eye: '#FFF0D9'}}
        });
    }

    // The two low shells have a separate leg and pincer projection.
    for (const [key, fur] of [['crab', '#F15F41'], ['spider', '#302542']]) {
        rig.addAnimal(key, {pose: bubbleLetters, word: 'PEEP', coats: {[key]: {fur}}});
    }
    // The controller may change its label midway through a pose (calling
    // while running, for example). Turn the neck from the blended angles,
    // so that a new input never moves the head a second time in one frame.
    function visiblePose(pose, state) {
        const {ss}=CatClips.tools;
        if (state==='spinFall' && pose.eyes.dizzy>0) {
            // Each animal lands at its own angle. Remove only the
            // incoming bearing when showing the dazed expression.
            const phase=pose.eyes.phase/(6*Math.PI);
            const weight=ss(.4,.59,phase)*(1-ss(.815,.9,phase));
            if (weight) {
                const spin=CatClips.clips.spinFall.pose(phase,0).root.yaw;
                const offset=pose.root.yaw-spin;
                const bearing=offset-2*Math.PI*Math.floor((offset+Math.PI-1e-6)/(2*Math.PI));
                const yaw=pose.root.yaw-weight*(bearing-.22*Math.sin(bearing));
                pose={...pose,root:{...pose.root,yaw}};
            }
        }
        const upright=(1-ss(0,19,pose.root.pivotY))*(1-pose.eyes.dizzy);
        if (!upright) return pose;
        // Compensate for the viewing angle, leaving an intentional head
        // turn (sniffing, watching or listening) free to move both ways.
        const heading=pose.root.yaw;
        const seated=(1-ss(15,24,pose.pelvis.y))*ss(6,16,pose.chest.y-pose.pelvis.y);
        const side=ss(.18,.96,1-Math.cos(heading));
        const turn=upright*Math.sin(heading)*(.50*side+(.66-.50*side)*seated);
        if (!turn) return pose;
        if (rig.coat==='crab' || rig.coat==='spider') {
            return {...pose,root:{...pose.root,yaw:pose.root.yaw-turn}};
        }
        return {...pose,head:{...pose.head,yaw:pose.head.yaw-turn}};
    }

    function resolve(pose, state) {
        pose = visiblePose(pose, state);
        return {pose, model:rig.solve(pose)};
    }

    function draw(ctx, input, options) {
        const {pose,model:m}=options.resolved || resolve(input,options.state);
        if (!['crab', 'spider'].includes(rig.coat)) {
            // Project soft contact shadows from each joint onto the floor.
            // Avoid the 8-11 overlapping outline meshes of the full shadow pass.
            if (pose.shadow.alpha > .002) {
                ctx.save();
                ctx.translate(options.x || 0, options.y || 0);
                ctx.scale(options.scale, options.scale*Math.sin(rig.ELEVATION));
                ctx.globalAlpha = pose.shadow.alpha;
                const shadow = (p, r, a) => ctx.shadow(p.x, p.z, r*pose.shadow.scale, a);
                shadow(m.pelvis, 27, .14);
                shadow(m.chest, 24, .1);
                for (const leg of [m.legFL, m.legFR, m.legBL, m.legBR]) {
                    shadow(leg.foot, 12, .15 * Math.max(0,1-leg.foot.y/24));
                }
                for (let i=2; i<m.tail.length; i+=3) {
                    if (m.tail[i].y<15) shadow(m.tail[i], 10, .1*(1-m.tail[i].y/15));
                }
                ctx.restore();
            }
            // Orbit above the raised paws instead of across the muzzle.
            const stars=pose.fx.stars>.01;
            // Reuse the solved joints. The rig paints the spinner on the forehead.
            rig.draw(ctx, pose, {...options, model:m,shadow:false,light:shaded,fx:!stars,
                rim:!['panda','fox'].includes(rig.coat) && (!shaded || ctx.pixelRatio>3)});
            if (stars) {
                ctx.save();
                ctx.translate(options.x || 0,options.y || 0);
                ctx.scale(options.scale,options.scale);
                const head={...m.head,y:m.head.y+16};
                rig.drawFx(ctx,pose,{},Object.assign(Object.create(m),{head}));
                ctx.restore();
            }
            return;
        }
        const crab = rig.coat === 'crab';
        const retreat = options.retreat || 0;
        const {ss}=CatClips.tools;
        const rest=(1-ss(16,36,pose.head.y))*(1-pose.eyes.dizzy);
        const roll=ss(0,20,pose.root.pivotY);
        const inverted=ss(1.32,2.3,Math.abs(pose.root.roll))*pose.eyes.dizzy;
        const tilt=pose.root.roll-pose.root.pitch+pose.head.roll*(crab ? .32 : .43);
        // Pull the claws in as the shell tips onto an edge. A spider
        // gathers all eight legs underneath, then opens out to land.
        const edge=Math.sin(tilt), over=.5-.5*Math.cos(tilt);
        const fold=crab ? .4+.38*edge*edge+.2*over : .31+.66*over;
        const tuck=Math.max(ss(.06,.77,retreat),.81*rest*(1-roll),roll*fold,.16*inverted);
        const ink = '#25172C', white = '#FFF9F1', fur = coats[rig.coat].fur;
        const h = rig.project(m.head);
        const turn=Math.sin(pose.root.yaw), front=Math.cos(pose.root.yaw);
        const height=Math.max(12,Math.min(23,pose.chest.y*.25+pose.head.y*.19+2));
        const lift=Math.max(0,pose.root.y)*.83;
        const eyes=pose.eyes;
        const sideView=turn*turn;
        const faceX=turn*(crab ? 8 : 12)+pose.head.yaw*4;
        const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
        // Rotate the paired eye housings up over the brow. Only the front
        // surfaces (pupils, lids and mouth) disappear as the head turns away.
        const u=clamp((front+.23)/.55,0,1);
        const depth=u*u*(3-2*u);
        const rear=1-depth;
        const eyeY=crab ? -13-2*rear : -3+front*3-11*rear;
        // The rotating shell is wider than it is tall. Lift the centre
        // by the projected radius so the lower edge clears the ground.
        const clearance=roll*(Math.hypot(16,(crab ? 29 : 28)*edge)-13);
        const swing=pose.tail.phase, drive=clamp(pose.tail.wave,0,1);
        // In the dizzy turn the front and rear feet set the rhythm for
        // the extra legs. Release them as the shell starts to topple.
        const spin=options.state==='spinFall' ? CatClips.tools.win(eyes.phase/(6*Math.PI),0,.49,.06) : 0;
        // Keep the elbow connected to its shoulder in a swat or a tumble.
        // The underlying foot coordinates also contain the body rotation,
        // so take local-space gait offsets before rotating the whole rig.
        const limbs=[-1,1].map(side=>{
            const paw=side>0 ? pose.legFL : pose.legFR;
            const back=side>0 ? pose.legBL : pose.legBR;
            const pivot=spin*clamp((paw.z-back.z-34)/15,-1,1)*clamp(-back.z/8,0,1);
            const joint=side>0 ? pose.earL : pose.earR;
            return {side,pivot,reach:ss(18,39,paw.z),up:ss(0,32,paw.y),
                spread:clamp((paw.x*side-10)*.35,-5,7),grip:joint.splay,
                stride:drive*side*Math.sin(swing)+pivot};
        });
        function line(x,y,kx,ky,tx,ty,width,color) {
            ctx.beginPath();
            ctx.moveTo(x,y);
            ctx.quadraticCurveTo(kx,ky,tx,ty);
            ctx.lineWidth=width;
            ctx.strokeStyle=color;
            ctx.stroke();
        }
        function shell(rim,top,bottom) {
            if (rim || !shaded) return rim ? white : fur;
            const color=ctx.createLinearGradient(-5,top,2,bottom);
            color.addColorStop(0,tint(fur,.44));
            color.addColorStop(.46,fur);
            color.addColorStop(1,tint(fur,-.26));
            return color;
        }
        function claw(limb,rim) {
            const {side,up,reach,stride,spread,grip}=limb;
            const brace=roll*side*edge;
            const x=side*(33+reach*4+stride*2+spread-11*tuck-3*brace)*(1-.28*sideView)+turn*6;
            const y=-6-15*up+turn*side*6+8*reach+8*tuck;
            line(side*14,5,side*(27-7*sideView),9,x,y, rim ? 15 : 9,rim ? white : fur);
            ctx.save();
            ctx.translate(x,y);
            ctx.scale(side,1);
            ctx.rotate(.32+.51*up-.14*stride+.62*reach-.51*tuck);
            const gap=clamp(5-4*reach+4*grip-2*brace,.55,8);
            ctx.beginPath();
            ctx.moveTo(-11,2);
            ctx.bezierCurveTo(-15,-8,-8,-17,-5,-16);
            ctx.bezierCurveTo(-gap,-16,-gap,-7,-1,-6);
            ctx.bezierCurveTo(gap,-5,gap,-17,8,-15);
            ctx.bezierCurveTo(15,-12,15,4,8,9);
            ctx.bezierCurveTo(2,14,-8,12,-11,2);
            ctx.closePath();
            ctx.fillStyle=shell(rim,-17,11);
            ctx.fill();
            if (rim) {
                ctx.lineWidth=5.8;
                ctx.strokeStyle=white;
                ctx.stroke();
            }
            ctx.restore();
        }
        ctx.save();
        ctx.translate(options.x || 0,options.y || 0);
        ctx.scale(options.scale,options.scale);
        ctx.save();
        ctx.scale(1,.32);
        ctx.shadow(0,2,(47-11*tuck)*pose.shadow.scale,.21*pose.shadow.alpha);
        ctx.restore();
        ctx.save();
        ctx.translate(h.x*.23,-height-lift*.65-clearance);
        ctx.rotate(tilt);
        const lower=tint(fur,-.19);
        for (const rim of [true,false]) {
            const r=rim ? 2.9 : 0, legColor=rim ? white : lower;
            for (const {side,stride,up,reach,spread,pivot} of limbs) {
                for (let i=crab ? 2 : 3;i>=0;i--) {
                    // A diagonal pair supports a jumping spider at each
                    // transfer. A crab passes a wave down each side.
                    const beat=swing+(side<0 ? Math.PI : 0)+i*(crab ? 2.0944 : 2.84);
                    const scuttle = crab ? Math.sin(retreat*Math.PI*4)*Math.sin(retreat*Math.PI) : 0;
                    const phase=drive*Math.sin(beat)+(i%2 ? 1 : -1)*scuttle;
                    const turnStep=(i%2 ? 1 : -1)*pivot;
                    const airborne=Math.max(0,Math.cos(beat));
                    const step=airborne*airborne*drive;
                    const foldLeg=clamp(tuck+roll*edge*((1.5-i)*.095+side*.13),0,1);
                    const span=crab ? (12+7.7*i)*(1-.32*foldLeg) : (24+7.6*i)*(1-.46*foldLeg);
                    const lead=!crab && !i;
                    const reachX=lead ? spread+5*reach+3*up : 0;
                    const tx=side*(span+reachX+1.7*turnStep)*(1-sideView*.13)+turn*(1.5-i)*1.6+
                        phase*(crab ? 4.1 : 2.3);
                    const balance=tx*Math.sin(tilt)*(1-ss(.13,.45,Math.abs(tilt)));
                    const flutter=inverted*(4+3.5*Math.sin(pose.eyes.phase*2.5+i*2+side));
                    const ty=height-1-i*1.45-step*(crab ? 4 : 6)-4*Math.max(0,turnStep)-foldLeg*(8+i)-balance+flutter;
                    if (crab) {
                        line(side*9,3,tx+side*4,ty-1,tx,ty,4+r*2,legColor);
                    } else {
                        const kx=tx+side*(2+phase-(lead ? 6*up : 0));
                        const ky=-7-i*1.7-(lead ? up*14 : up*2)-step*4+Math.abs(stride)*2;
                        const tipY=ty-(lead ? up*(42-26*spin) : 0);
                        const color=rim ? white : lead ? '#453253' : fur;
                        line(0,4,kx*.8,ky-3,kx,ky,5.5+2*r,legColor);
                        line(kx,ky,kx+side*5,ky+7,tx,tipY,5+2*r,color);
                        if (lead) spot(ctx,tx,tipY,3.16+r,3.16+r,color);
                    }
                }
            }
            if (crab) {
                for (const limb of limbs) claw(limb,rim);
                spot(ctx,0,1,27-sideView*5+r,14+r,shell(rim,-13,15));
            } else {
                const abdomen=clamp((pose.pelvis.y-28)*.45,-5,6);
                spot(ctx,-turn*12+pose.pelvis.x*.44,-3-front*6-abdomen,22+r,17+r,shell(rim,-27,8));
                spot(ctx,faceX,front*3,19+r,15+r,shell(rim,-15,16));
            }
            for (const side of [-1,1]) {
                const joint=side>0 ? pose.earL : pose.earR;
                const stalk=crab ? clamp(joint.pitch*6,-3.5,4.5)*(1-rear) : 0;
                const x=faceX+side*(8-1.35*sideView), y=eyeY-stalk;
                if (crab || rear>0 || !rim) {
                    const back = rim ? white : rear ? tint(fur,-.19*rear) : fur;
                    spot(ctx,x,y,6.6+r,7.4+r,back,rim && !crab ? rear : 1);
                }
                if (rim) continue;
                if (rear>0) {
                    spot(ctx,x,y-1,5.5,5.7,fur,rear);
                    spot(ctx,x-1.3,y-3.5,2.9,1.6,white,rear*(shaded ? .24 : .14),-.36);
                }
                if (!depth) continue;
                ctx.save();
                ctx.globalAlpha*=depth;
                if (!crab) spot(ctx,x+side*6,y-5,2,2,ink);
                const open=clamp(eyes.open,0,1)*(1-ss(.25,1,eyes.happy));
                if (eyes.dizzy>.5) {
                    spot(ctx,x,y,5.5,5.9,white);
                    ctx.beginPath();
                    for (let j=0;j<=30;j++) {
                        const a=(j/30*4.3*Math.PI+eyes.phase)*side;
                        const radius=.25+4.15*j/30;
                        const px=x+Math.cos(a)*radius, py=y+Math.sin(a)*radius;
                        if (j) ctx.lineTo(px,py);
                        else ctx.moveTo(px,py);
                    }
                    ctx.strokeStyle=ink;
                    ctx.lineWidth=1.25;
                    ctx.stroke();
                } else {
                    if (open<.2) {
                        ctx.save();
                        ctx.globalAlpha*=1-ss(.05,.2,open);
                        line(x-3.5,y,x,y+3-6*eyes.happy,x+3.5,y,1.55,crab ? ink : white);
                        ctx.restore();
                    }
                    const width=.36+.64*depth;
                    const iris=x+turn*3*rear;
                    ctx.globalAlpha*=ss(0,.095,open);
                    spot(ctx,iris,y,5.3*width,5.9*open,white);
                    const dx=(eyes.focus?.x ?? eyes.lookX)*1.1;
                    const dy=(eyes.focus?.y ?? eyes.lookY)*1.1*open;
                    spot(ctx,iris+dx*width,y+dy,4.1*width,4.6*open,ink);
                    spot(ctx,iris+(dx-1.4)*width,y+dy-2*open,1.2*width,1.45*open,white);
                }
                ctx.restore();
            }
        }
        ctx.globalAlpha*=depth;
        if (eyes.dizzy>.5) {
            line(faceX-4,6,faceX-2,3,faceX,6,1.4,crab ? ink : white);
            line(faceX,6,faceX+2,9,faceX+4,6,1.4,crab ? ink : white);
        } else line(faceX-4,5,faceX,10+pose.mouth.open*6,faceX+4,5,1.4,crab ? ink : white);
        ctx.restore();
        if (pose.spinner.alpha > .1) {
            ctx.beginPath();
            ctx.arc(h.x*.23,-height-31,6,pose.spinner.phase*6.28,pose.spinner.phase*6.28+5);
            ctx.lineWidth=3;
            ctx.strokeStyle=ink;
            ctx.stroke();
        }
        // The low shell sits much closer to the ground than the source
        // quadruped. Anchor call bubbles and sleep symbols to its real face.
        const anchor=height+lift*.65+clearance+(pose.fx?.zzz ? 10 : -7);
        const head={x:h.x*.23+faceX,y:anchor/Math.cos(rig.ELEVATION),z:0};
        const view=options.view?.map((v,i)=>(v-(i%2 ? options.y : options.x))/options.scale);
        rig.drawFx(ctx,pose,{view},Object.assign(Object.create(m),{head}));
        ctx.restore();
    }

    function tint(color,amount) {
        const rgb=parseInt(color.slice(1),16);
        const channel=shift=>Math.round(((rgb>>shift)&255)*(1-Math.abs(amount))+255*Math.max(0,amount));
        return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
    }

    const warm = {shade:[190,145,117],dark:.92,glow:[255,217,161],bright:.32,
                  back:[255,184,131],rim:.12,from:-.34,to:.72};
    const cool = {shade:[124,128,150],dark:.94,glow:[113,120,148],bright:.115,
                  back:[107,116,134],rim:.05,from:-.33,to:.8};
    // Use the same coat boundaries as the flat sprite sheet. Drawing many
    // nested copies of each leg and tail to simulate light both changes the
    // markings and duplicates the surface lighting pass.
    const patterns=petPatterns({visibility,mask,spot,eyeRim});
    for (const breed of ['dog','pug','dachshund','golden']) {
        const paint=rig.ANIMALS[breed].paint;
        rig.ANIMALS[breed].paint=(c,m,p,t,style)=>{
            paint(c,m,p,t,style);
            patterns.pads(c,m,p,t,style,breed==='dog' ? '#613027' : '#7F4436');
        };
        const spec=rig.LIT[breed].own;
        spec.paint=rig.ANIMALS[breed].paint;
        spec.skull=rig.ANIMALS[breed].skull;
        spec.ears=rig.ANIMALS[breed].ears;
    }
    rig.ANIMALS.panda.light=warm;
    rig.ANIMALS.fox.light=warm;
    const models = registerPetModels({rig, warm, bubbleLetters, patterns});
    registerPetMotion(rig, models);
    // At preview scale keep a faint separation between folded paws.
    // On the live cursor the normal map supplies enough contrast on its own.
    const rimColors = Object.fromEntries(Object.entries(coats).map(([key,coat])=>[key,coat.rim]));
    const dogEar=coats.dog.ear;
    // These breeds paint their own cheek, leg and tail markings. Keep
    // each pattern intact instead of drawing a second tabby over it.
    const patterned=new Map(['scottishFold','munchkin','bengal'].map(key=>{
        const {tabby,bands}=models[key];
        return [key,{tabby,bands}];
    }));
    function configure(key, light, style) {
        // Previews, thumbnails and the desktop share the same cache key.
        // A plain colour keeps the original pattern of existing presets.
        const original=patterned.get(key);
        const [color, stripes=key==='orange' || original ? 'auto' : 'off']=(style || '').split('|');
        rig.ANIMALS.cat.light = key==='black' && !color ? cool : warm;

        shaded = light;
        rig.look = light ? 'lit' : 'flat';
        const lit = rig.LIT[key];
        if (lit) {
            if (!lit.made) lit.made={...coats[key],...lit.coat};
            lit.made.fur = color || lit.coat.fur;
        }
        const coat = coats[key];
        const rim = rimColors[key];
        if (rim && light) {
            const rgb=parseInt(rim.slice(1),16);
            const target=lit ? lit.made : coat;
            target.rim=`rgba(${rgb>>16},${rgb>>8&255},${rgb&255},.28)`;
        } else if (rim) coat.rim=rim;
        if (!defaults.has(key)) defaults.set(key, coat.fur);
        coat.fur = color || (key === 'black' && shaded ? '#131419' : defaults.get(key));
        if (stripes==='auto') {
            const rgb=parseInt(coat.fur.slice(1),16);
            const lightness=((rgb>>16)*3 + (rgb>>8&255)*6 + (rgb&255))/10;
            coat.stripe=!color && original ? original.tabby :
                !color && key==='orange' ? '#C55F14' : tint(coat.fur,lightness<60 ? .20 : -.35);
        } else {
            coat.stripe=stripes==='off' ? null : stripes;
        }
        if (original) {
            models[key].tabby=coat.stripe;
            models[key].bands=coat.stripe ? original.bands : 0;
            coat.stripe=null;
        }
        if (key==='dog') {
            coat.ear=color ? tint(color,-.36) : dogEar;
            lit.made.ear=color ? coat.ear : lit.coat.ear;
        }
        if (key === 'black') coat.pupil = shaded || color ? '#050505' : null;
    }
    return {configure, resolve, draw};
})();

const samplePaths = new Paths();
function samplePet(coat, clip, phase, facing, light, color, ratio, transition=1, yaw=-Math.PI/4, debug=false, focusX=0, focusY=0, headX=0, headY=0, tracking=false) {
    appearance.configure(coat, light, color);
    CatRig.coat = coat;
    CatClips.animal = CatRig.animal;
    let pose = CatClips.clips[clip].pose(phase, yaw);
    pose.root.yaw += yaw;
    function seated(p) {
        if (tracking) {
            // Look toward the pointer without rotating the seated body. Leave
            // enough room on both sides of the face for the far eye.
            p.head.yaw += .31 + .52*headX;
            p.head.pitch -= .14 + .235*headY;
            p.head.roll += .09*headX - .075;
            p.eyes.lookX=focusX*.62;
            p.eyes.lookY=focusY*.6;
        } else {
            p.head.yaw += facing * (coat === 'panda' ? .92 : 1.04);
            p.head.roll += (light ? .07 : 0) + facing * (coat === 'panda' ? .04 : .14);
        }
    }
    if (clip === 'sit') seated(pose);
    if (clip === 'purr360' || clip === 'meow') pose.fx.phase = phase;
    if (transition < 1) {
        const sit = CatClips.clips.sit.pose(.75, yaw);
        sit.root.yaw += yaw;
        seated(sit);
        pose = CatPose.lerp(sit, pose, transition);
    }
    // The rig interpolates numeric channels. A pointer vector has to be
    // attached after that step, including the return from a preview action.
    if (tracking && (clip==='sit' || transition<1)) {
        const weight=clip==='sit' ? 1 : 1-transition;
        pose.eyes.focus={x:focusX*weight,y:focusY*weight};
    }
    samplePaths.start(0, 0);
    samplePaths.pixelRatio = ratio;
    appearance.draw(samplePaths, pose, {state:clip,scale: debug ? 1 : CatRig.ANIMALS[CatRig.animal].scale, debug});
    return samplePaths.finish();
}
