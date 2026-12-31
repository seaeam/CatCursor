'use strict';
// Paths are sent to Core Graphics in one numeric buffer per layer per frame.
// The first five numbers are count, x, y, sleeping and turning.
class Paths {
    constructor() {
        this.data = new Float64Array(16384);
        this.stack = [];
        this.pixelRatio = 1;
        this.globalAlpha = this.lineWidth = 1;
        this.fillStyle = this.strokeStyle = '#000000';
    }
    start(x,y) {
        this.n = 5;
        this.data[1] = Math.round(x);
        this.data[2] = Math.round(y);
        this.data[3] = this.data[4] = 0;
    }
    reserve(count) {
        if (this.n+count > this.data.length) {
            const larger = new Float64Array(Math.max(2*this.data.length, this.n+count));
            larger.set(this.data);
            this.data = larger;
        }
    }
    emit(...values) {
        this.reserve(values.length);
        this.data.set(values,this.n);
        this.n += values.length;
    }
    finish() {
        this.data[0] = this.n;
        return this.data;
    }
    // The rig samples the initial canvas transform to size fine lines and eye details.
    getTransform() { return {a:this.pixelRatio,b:0}; }
    save() {
        this.stack.push([this.globalAlpha,this.fillStyle,this.strokeStyle,this.lineWidth]);
        this.emit(1);
    }
    restore() {
        [this.globalAlpha,this.fillStyle,this.strokeStyle,this.lineWidth] = this.stack.pop();
        this.emit(2);
    }
    translate(x,y) { this.emit(3,x,y); }
    scale(x,y) { this.emit(4,x,y); }
    rotate(a) { this.emit(5,a); }
    transform(...t) { this.emit(6,...t); }
    beginPath() { this.emit(7); }
    moveTo(x,y) { if (Number.isFinite(x+y)) this.emit(8,x,y); }
    // Contours produce thousands of segments per frame. Write coordinates
    // directly instead of allocating and copying a temporary array per segment.
    lineTo(x,y) {
        if (!Number.isFinite(x+y)) return;
        this.reserve(3);
        const n=this.n, d=this.data;
        d[n]=9; d[n+1]=x; d[n+2]=y;
        this.n=n+3;
    }
    closePath() { this.emit(10); }
    quadraticCurveTo(a,b,x,y) {
        if (!Number.isFinite(a+b+x+y)) return;
        this.reserve(5);
        const n=this.n, d=this.data;
        d[n]=11; d[n+1]=a; d[n+2]=b; d[n+3]=x; d[n+4]=y;
        this.n=n+5;
    }
    bezierCurveTo(...p) { if (p.every(Number.isFinite)) this.emit(12,...p); }
    arc(x,y,r,a,b,ccw) { this.emit(13,x,y,r,a,b,+!!ccw); }
    ellipse(x,y,w,h,angle) { this.emit(14,x,y,w,h,angle); }
    clip(rule) { this.emit(15,+(rule==='evenodd')); }
    color(c) {
        if (c.startsWith('#')) {
            let rgb = c.slice(1);
            if (rgb.length === 3) rgb = rgb.replace(/./g, v=>v+v);
            this.emit(parseInt(rgb,16),this.globalAlpha);
        } else {
            const [r,g,b,a=1] = c.slice(c.indexOf('(')+1,-1).split(',').map(Number);
            this.emit((r<<16)|(g<<8)|b,a*this.globalAlpha);
        }
    }
    createLinearGradient(x,y,a,b) { return new FurGradient([x,y,0,a,b,0]); }
    createRadialGradient(...coordinates) { return new FurGradient(coordinates); }
    fillRect(x,y,w,h) { this.beginPath(); this.rect(x,y,w,h); this.fill(); }
    fill(rule) {
        if (this.fillStyle instanceof FurGradient) {
            const {coordinates, stops} = this.fillStyle;
            this.emit(20,...coordinates,stops.length);
            for (const [position,color] of stops) {
                this.emit(position);
                this.color(color);
            }
        } else {
            this.emit(16,+(rule==='evenodd'));
            this.color(this.fillStyle);
        }
    }
    stroke() { this.emit(17,this.lineWidth); this.color(this.strokeStyle); }
    shadow(x,y,radius,alpha) {
        if (alpha > .001) this.emit(19,x,y,radius,alpha*this.globalAlpha);
    }
    // The rig computes an RGB light map from joint normals and depth. Pack
    // two RGBX pixels into each slot. Unused high bytes stay zero so each
    // slot is finite, even when a typed array crosses the native bridge.
    drawImage(surface,sx,sy,cols,rows,x,y,w,h) {
        this.emit(21,x,y,w,h,cols,rows);
        const slots = Math.ceil(cols*rows/2);
        this.reserve(slots);
        const dst = new Uint32Array(this.data.buffer, this.n*8, 2*slots);
        let offset=0;
        for (let row=sy;row<sy+rows;row++) {
            const src = row*surface.width+sx;
            for (let i=0;i<cols;i++) dst[offset++]=surface.rgb[src+i]&0x00ffffff;
        }
        if (offset<dst.length) dst[offset]=0;
        this.n+=slots;
    }
    rect(x,y,w,h) { this.emit(18,x,y,w,h); }
}
// Only pixel buffers are needed by the off-screen lighting pass in JSCore.
class OffscreenCanvas {
    constructor(width,height) { this.width=width; this.height=height; }
    getContext() { return this; }
    createImageData(w,h) { return {data:new Uint8ClampedArray(w*h*4)}; }
    putImageData(image) { this.rgb=new Uint32Array(image.data.buffer); }
}
class FurGradient {
    constructor(coordinates) { this.coordinates=coordinates; this.stops=[]; }
    addColorStop(position, color) { this.stops.push([position, color]); }
}
const petPaths = new Paths(), yarnPaths = new Paths();
let cat, yarn, held, released, grabbed, gripTime, lastX, lastY, sampled;
let preview, transition, displayed, margins;
const sin = Math.sin(CatRig.ELEVATION), cos = Math.cos(CatRig.ELEVATION);
function reset() {
    cat = yarn = preview = transition = displayed = margins = null;
    held = grabbed = sampled = false;
    lastX = lastY = undefined;
}
// Feed intermediate pointer samples to the gesture detector even between display frames.
function movePointer(x,y,now) {
    if (!cat) return;
    sampled = true;
    if (x===lastX && y===lastY) return;
    cat.pointerMove(x,y,now);
    lastX=x; lastY=y;
}
function scrollPointer(dx,dy,now) {
    if (preview) changePreview(null,now);
    if (cat) cat.scroll(dx,dy,now);
}
// Only menu previews bypass the controller. Blend their joints in model space
// and let the tail settle on the controller's longer (1.6x) time scale.
function changePreview(next,now) {
    transition = displayed && {from:displayed,start:now,duration:next ? 110 : 160};
    preview = next;
}
function blendPreview(p,now) {
    const {from,start,duration} = transition;
    const t = (now-start)/duration;
    if (t>=1.6) {
        transition = null;
        return p;
    }
    const ease = u=>u*u*u*(10+u*(6*u-15));
    const weight = ease(Math.min(t,1)), tail = ease(t/1.6);
    const pose = CatPose.lerp(from.pose,p.pose,weight);
    for (const key in pose.tail) {
        const prev = from.pose.tail[key], delta = p.pose.tail[key]-prev;
        pose.tail[key] = prev + tail*(key==='phase' ? CatPose.wrap(delta) : delta);
    }
    // These clocks wrap once per cycle. Never wind a spinner or a Z backwards.
    for (const key of ['spinner','fx','eyes']) pose[key].phase = p.pose[key].phase;
    return {...p,pose,x:from.x+(p.x-from.x)*weight,y:from.y+(p.y-from.y)*weight};
}
// Fit only the rendered animal. The OS hotspot, gesture history and preview
// interpolation continue to use the original desktop coordinates.
function fitDesktop(p,{pose,model:m},width,height,dt) {
    const {project,DIM,animal}=CatRig;
    const spec=CatRig.ANIMALS[animal];
    const h=project(m.head);
    const shell=animal==='crab' || animal==='spider';
    const pad=[32,58,32,17];
    function include(x,y,rx,ry=rx) {
        pad[0]=Math.max(pad[0],rx-x);
        pad[1]=Math.max(pad[1],ry-y);
        pad[2]=Math.max(pad[2],rx+x);
        pad[3]=Math.max(pad[3],ry+y);
    }
    function joint(v,r) {
        const q=project(v);
        include(q.x,q.y,r);
    }
    let overhead;
    if (shell) {
        const roll=Math.abs(Math.sin(pose.root.roll-pose.root.pitch));
        const lift=Math.max(0,pose.root.y-6);
        const up=Math.min(1,Math.max(pose.legFL.y,pose.legFR.y)/32);
        include(h.x*.23,-21-lift*.65,63,33+32*roll+(animal==='crab' ? 14*up : 0));
    } else {
        const stocky=animal==='giantPanda' || animal==='capybara';
        joint(m.pelvis,stocky ? 34 : 24);
        if (animal==='hermitCrab') {
            for (const [x,y,z,rx,ry,rz] of hermitShell) {
                const v=m._.F.vec({x,y,z});
                const pt={x:m.pelvis.x+v.x,y:m.pelvis.y+v.y,z:m.pelvis.z+v.z};
                joint(pt,Math.max(rx,ry,rz)+4);
                if (!overhead) overhead=overheadCenter(m,project,pt);
            }
        } else if (animal==='frog') overhead=overheadCenter(m,project);
        if (overhead) include(overhead.x,overhead.y,4);
        joint(m.chest,stocky ? 28 : 22);
        const skull=Math.max(...DIM.skull)*spec.head;
        joint(m.head,animal==='lion' ? 40 : skull+(animal==='hamster' ? 11 : 6));
        // The canine nose and lower jaw extend well beyond the skull.
        if ((spec.kind==='dog' || animal==='capybara') && spec.skull) {
            for (const strand of spec.skull(pose)) for (const part of strand)
                joint(m._.hp(part.x,part.y,part.z),Math.max(...part.r)*spec.head+4);
        }
        for (const ear of [m.earL,m.earR]) joint(ear.tip,stocky ? 16 : 13);
        if (animal==='axolotl') {
            for (const side of [-1,1]) for (let i=-1;i<=1;i++) {
                const ear=side>0 ? pose.earL : pose.earR;
                const {length,branch}=axolotlGill(side,ear,i,m._.hp);
                joint(branch(length),6);
                joint(branch(length*.67+5.2,5.6),6);
                joint(branch(length*.67+5.2,-5.6),6);
            }
        }
        for (const leg of [m.legFL,m.legFR,m.legBL,m.legBR]) {
            joint(leg.knee,12);
            joint(leg.foot,animal==='hermitCrab' ? 23 : 13);
            joint(leg.toe,9);
        }
        for(let i=0;i<m.tail.length;i++) joint(m.tail[i],m._.tr(i)+5);
        // Golden's 22-unit feathering continues past the final bone.
        if (animal==='golden') joint(m.tail[m.tail.length-1],27);
    }
    const base=pad.slice();
    const fx=pose.fx;
    if (fx.impactL || fx.impactR || p.state.startsWith('paw')) {
        for (const leg of [m.legFL,m.legFR]) include(leg.foot.x,leg.foot.z*sin,30,14);
    }
    if (fx.zzz) {
        if (shell) include(h.x*.23+28,-59-Math.max(0,pose.root.y-6)*.65,17);
        else include(h.x+28,h.y-42-(spec.sleepOffset || 0),17);
    }
    if (fx.stars || fx.hearts || fx.purr) include(h.x,h.y-37,46,30);
    if (pose.spinner.alpha) {
        if (overhead) include(overhead.x,overhead.y,12);
        else include(h.x,h.y-31,17,15);
    }
    if (fx.meow || p.state==='meow') pad[1]=Math.max(pad[1],85+(spec.bubble || 0)-h.y);

    // The silhouette must fit immediately. Allow extra room for the speech
    // bubble and impact lines over several frames before they become opaque.
    const fade=Math.exp(-dt/.14);
    if (margins) for(let i=0;i<4;i++) {
        const speed=dt*288/p.scale, previous=margins[i];
        const target=Math.min(pad[i],previous+speed);
        pad[i]=Math.max(base[i],previous-speed,target+Math.max(0,previous-target)*fade);
    }
    margins=pad;
    function fit(position,span,lo,hi) {
        const a=lo*p.scale+2, b=span-hi*p.scale-2;
        if(a>b) return (a+b)*.5;
        return Math.max(a,Math.min(b,position));
    }
    const x=fit(p.x,width,pad[0],pad[2]);
    const y=fit(p.y,height,pad[1],pad[3]);
    const grip=p.grip && {...p.grip,x:p.grip.x+x-p.x,y:p.grip.y+y-p.y};
    return {...p,x,y,grip};
}

function updatePet(now,dt,x,y,width,height,coat,size,action,dx,dy,pixelRatio=1,loading=false,retreat=0) {
    if (CatRig.coat !== coat) reset();
    CatRig.coat = coat;
    CatClips.animal = CatRig.animal;
    const scale = size*CatRig.ANIMALS[CatRig.animal].scale;
    if (!cat) cat = CatController.create({x,y,scale});
    cat.setScale(scale);
    cat.setBounds(width,height);
    // A display-time poll can be ahead of queued mouse events. Use it only
    // when no timestamped movement arrived since the previous display frame.
    if (!sampled) movePointer(x,y,now);
    sampled = false;
    cat.setLoading(loading);
    if (loading && preview) changePreview(null,now);
    if (!loading && action.startsWith('preview:')) {
        const name = action.slice(8);
        if (Object.hasOwn(CatClips.clips,name)) changePreview({name,start:now,x,y},now);
    } else if (preview && (action || Math.hypot(x-preview.x,y-preview.y)>
        (preview.name==='sleep' ? CatController.TUNE.wakePx : 5))) {
        // The tray can show sleep before the live controller has settled.
        // Carry that pose into the controller's wake instead of cutting to a walk.
        const rise=!action && preview.name==='sleep' && cat.state!=='sleep';
        changePreview(null,now);
        if (rise) {
            cat.trigger('wake');
            if (transition) transition.duration=320;
        }
    }
    if (action==='drag' && !held) beginYarn(x,y,scale,width,height);
    if (action==='hold' && !grabbed) grabbed = cat.grab();
    if (action==='drop') {
        if (held) releaseYarn(now);
        else if (grabbed) cat.drop();
        grabbed = false;
    }
    if (action==='scroll') scrollPointer(dx,dy,now);
    if (['left','right','both'].includes(action)) cat.press(action,lastX,lastY,now);
    if (action==='up' || action==='down') cat.meow(action==='up' ? 1 : 0);
    // The controller caps each step at 50 ms. Keep the full breathing / Z cycle at 10 FPS.
    const steps = Math.max(1,Math.ceil(dt/.05));
    let p;
    for (let i=1;i<=steps;i++) {
        const time = Math.max(0,now-(steps-i)*dt*1000/steps);
        p = cat.update(dt/steps,time);
    }
    if (preview) {
        const clip = CatClips.clips[preview.name];
        const phase = (now-preview.start)/(clip.duration*1000);
        if (phase>=1) changePreview(null,now);
        else {
            const yaw = preview.x>width/2 ? -Math.PI/4 : Math.PI/4;
            const pose = clip.pose(phase,yaw);
            pose.root.yaw += yaw;
            if (preview.name==='purr360' || preview.name==='meow') pose.fx.phase = phase;
            const reach = cat._.facts.reach*scale;
            p = {pose, scale, state:preview.name,
                x:Math.max(95*scale,Math.min(width-95*scale,preview.x-reach*Math.sin(yaw))),
                y:Math.max(135*scale,Math.min(height-45*scale,preview.y-reach*sin*Math.cos(yaw)))};
        }
    }
    if (transition) p = blendPreview(p,now);
    displayed = p;
    if (retreat > 0) p = presencePose(p,coat,retreat);
    let resolved;
    if (Math.min(p.x,width-p.x,p.y,height-p.y)<165*scale) {
        resolved=appearance.resolve(p.pose,p.state);
        p=fitDesktop(p,resolved,width,height,dt);
    } else margins=null;
    petPaths.pixelRatio = pixelRatio;
    petPaths.start(p.x,p.y);
    petPaths.data[3] = +(p.state==='sleep' && !yarn && !preview && !transition);
    petPaths.data[4] = +(p.state==='purr360');
    const left = 150-petPaths.data[1], top = 190-petPaths.data[2];
    appearance.draw(petPaths,p.pose,{state:p.state,resolved,retreat,x:left+p.x,y:top+p.y,scale:p.scale,
        view:[left,top,width+left,height+top]});
    yarnPaths.start(0,0);
    if (yarn) drawYarn(p,dt,now);
    return petPaths.finish();
}
function ballFrame() { return yarnPaths.finish(); }
function beginYarn(x,y,scale,width,height) {
    yarn = createYarn();
    yarn.bounds(0,width,0,height,scale,true);
    const b = yarn.b;
    b.x = x;
    b.z = (y+b.r*cos)/sin;
    for (const [i,t] of b.tail.entries()) {
        t.x = x+i*b.r*.2;
        t.z = b.z+Math.sin(i*.62)*b.r*.42;
    }
    held = true;
    gripTime = 0;
    grabbed = cat.grab({height:b.r*1.45/scale,dy:b.r*cos});
}
function releaseYarn(now) {
    cat.drop();
    held = false;
    released = now;
    const b = yarn.b;
    const speed = Math.hypot(b.vx,b.vz);
    const factor = speed < 60 ? 0 : Math.min(1,1100/speed);
    b.vx *= factor;
    b.vz *= factor;
}
function drawYarn(p,dt,now) {
    if (!yarn) return;
    const b = yarn.b;
    if (held) {
        if (!grabbed) grabbed = cat.grab({height:b.r*1.45/p.scale,dy:b.r*cos});
        gripTime += dt;
        const g = p.grip?.g || 0, angle = p.pose.root.yaw;
        const x = p.hotspot.x, y = p.hotspot.y+b.r*cos;
        const tx = x+g*((p.grip?.x || 0)+Math.sin(angle)*b.r*.85-x);
        const ty = y+g*((p.grip?.y || 0)+Math.cos(angle)*b.r*.85*sin-y);
        const blend = Math.max(1-Math.exp(-dt/.035),Math.min(1,gripTime/.3));
        yarn.carry(b.x+(tx-b.x)*blend,b.z+(ty/sin-b.z)*blend,dt);
    } else if (now-released>=900) {
        yarn = null;
        return;
    }
    yarn.step(dt,held);
    yarnPaths.start(b.x,b.z*sin);
    yarnPaths.save();
    yarnPaths.globalAlpha = held ? 1 : Math.min(1,(900-now+released)/500);
    yarnPaths.translate(150-yarnPaths.data[1],190-yarnPaths.data[2]);
    yarn.draw(yarnPaths);
    yarnPaths.restore();
}

function prepareMotion(coat,scale) {
    for (let i=0; i<10; i++) {
        updatePet(i*10,.01,400+i*3,350,1200,800,coat,scale,i<3?'':'drag',0,0,2);
    }
    reset();
}
