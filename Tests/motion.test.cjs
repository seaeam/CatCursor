const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Run the shipped rig and path encoder, including their actual timing and gesture thresholds.
const world = vm.createContext({});
for (const file of ['macOS/animals.js','Resources/yarn.js','macOS/Geometry.js',
                    'macOS/PetPatterns.js','macOS/PetModels.js','macOS/PetPresence.js','macOS/Appearance.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),world,{filename:file});
}
const inspect = vm.runInContext('() => ({state:cat.state,preview:preview?.name,yarn:!!yarn})',world);
const clips = {
    idle:[32,4], walk:[16,.72], run:[12,.44], sit:[32,4], loading:[32,3.2],
    lieDown:[32,2.1], sleep:[32,3.6], wake:[42,2.8], pawLeft:[16,.42],
    pawRight:[16,.42], pawBoth:[20,.52], spinFall:[48,3.6], purr360:[40,2.6],
    stretch:[24,2.8], meow:[28,1.1], roll:[24,.64]
};
function frame(ms,{x=400, action='', dy=0, dt=1/30, loading=false, coat='black'}={}) {
    const a = world.updatePet(ms,dt,x,400,1200,800,coat,.95,action,0,dy,2,loading);
    assert.ok(a[0]>5);
    return inspect();
}
function sequence(count,inputs) {
    world.reset();
    return Array.from({length:count},(_,i)=>frame(i*1000/30,inputs(i)).state);
}

test('all 16 animation clips use the reference frame counts and finish at the clip duration',()=>{
    for (const [name,[count,duration]] of Object.entries(clips)) {
        const c = world.CatClips.clips[name];
        assert.deepEqual([c.frames,c.duration],[count,duration],name);
        world.reset();
        frame(0,{action:'preview:'+name});
        for(let i=0;i<count;i++){
            assert.equal(frame(1000*duration*i/count).preview,name);
            const a=world.ballFrame();
            assert.equal(a[0],5);
        }
        assert.equal(frame(1000*duration).preview,undefined);
    }
    frame(4500,{action:'preview:walk'});
    assert.equal(frame(4550,{x:415}).preview,undefined);
});
test('walking, running, rest and a small movement to wake',()=>{
    for(const [stride,state] of [[3,'walk'],[10,'run']]){
        assert.ok(sequence(25,i=>({x:400+i*stride})).includes(state));
    }
    const rest=sequence(285,i=>({x:400+(i>=180?9:0)}));
    assert.deepEqual([...new Set(rest)].slice(0,5),['idle','sit','lieDown','sleep','wake']);
});
test('crossing displays during spinFall leaves the pet in place until it can run again',()=>{
    world.reset();
    let first, chasing = false;
    for(let i=0;i<150;i++){
        const moved = i>=24;
        const x = moved ? 3900 : 400+100*Math.sin(i*Math.PI/3);
        const pose = world.updatePet(i*1000/30,1/30,x,moved?1100:400,5500,1500,
            'black',.95,'',0,0,moved?1:2);
        if(i===23) first = [pose[1],pose[2]];
        if(moved && i<100){
            assert.equal(inspect().state,'spinFall');
            assert.ok(Math.hypot(pose[1]-first[0],pose[2]-first[1])<50);
        }
        if(i>=100 && pose[1]>800 && pose[1]<3400 && inspect().state==='run') chasing=true;
        if(i===149) assert.ok(Math.hypot(pose[1]-x,pose[2]-1100)<100);
    }
    assert.ok(chasing);
});
test('clicks and volume trigger the corresponding animation, wheel finishes rolling',()=>{
    for(const [action,expected] of Object.entries({
        left:'pawLeft', right:'pawRight', both:'pawBoth', up:'meow', down:'meow', scroll:'roll'
    })){
        const states=sequence(42,i=>i===3?{action,dy:120}:{});
        assert.ok(states.includes(expected),action);
        assert.notEqual(states.at(-1),expected);
    }
});
test('loading, hold without yarn, and yarn release have independent lifetimes',()=>{
    assert.ok(sequence(45,()=>({loading:true})).includes('loading'));
    for(const action of ['hold','drag']){
        world.reset();
        frame(0);
        for(let i=1;i<=20;i++) {
            const f=frame(i*30,{action});
            assert.equal(f.state,'stretch');
            assert.equal(f.yarn,action==='drag');
        }
        frame(630,{action:'drop'});
        assert.equal(frame(700).yarn,action==='drag');
        assert.equal(frame(1530).yarn,false);
    }
});
test('a busy cursor wakes a sleeping pet without movement and clears automatically',()=>{
    const spinner=vm.runInContext('() => displayed.pose.spinner',world);
    world.reset();
    for(let i=0;i<55;i++){
        assert.notEqual(frame(i*100,{dt:.1}).state,'loading');
        assert.equal(spinner().alpha,0);
    }
    assert.equal(inspect().state,'sleep');
    assert.equal(frame(5500,{dt:.1,loading:true}).state,'loading');
    const phase=spinner().phase;
    for(let i=1;i<=30;i++)frame(5500+i*1000/30,{loading:true});
    assert.ok(spinner().alpha>.95);
    assert.notEqual(spinner().phase,phase);
    for(let i=1;i<=15;i++)frame(6500+i*1000/30,{loading:true,x:400+i*4});
    assert.ok(spinner().alpha>.95,'movement should not dismiss a busy cursor');
    for(let i=1;i<=60;i++) {
        assert.notEqual(frame(7000+i*100,{dt:.1,x:460}).state,'loading');
    }
    assert.equal(spinner().alpha,0);
    assert.equal(inspect().state,'sleep');
});
test('a new busy cursor interrupts the current preview and clears on recovery',()=>{
    world.reset();
    frame(0,{action:'preview:idle'});
    assert.equal(frame(100,{loading:true}).preview,undefined);
    assert.equal(frame(300,{loading:true,action:'preview:sleep'}).state,'loading');
    assert.equal(inspect().preview,undefined);
    assert.notEqual(frame(360).state,'loading');
});
test('small and large shakes turn and tumble, then return to following',()=>{
    for (const [amp,period,expected] of [[20,6,'purr360'],[100,3,'spinFall']]){
        const states=sequence(135,i=>({x:400+amp*Math.sin(Math.min(i,24)*Math.PI/period)}));
        assert.ok(states.includes(expected),expected);
        assert.notEqual(states.at(-1),expected);
    }
});
test('10 Hz sleep keeps the 20 Hz motion clock and Z phase',()=>{
    function paths(hz){
        world.reset();
        for(let i=0;i<150;i++)frame(i*1000/30);
        for(let i=1;i<=hz;i++){
            const a=world.updatePet(5000+i*1000/hz,1/hz,400,400,1200,800,'black',.95,'',0,0,2);
            assert.equal(a[3],1);
            if(i===hz)return Array.from(a.subarray(0,a[0]));
        }
    }
    assert.deepEqual(paths(10),paths(20));
});

test('at desktop corners the animal stays on screen and the true pointer stays at the corner',t=>{
    const draw=world.CatRig.draw;
    const controller=vm.runInContext('() => displayed',world);
    let placed;
    world.CatRig.draw=(ctx,pose,opts)=>{
        const x=ctx.data[1]-150+opts.x, y=ctx.data[2]-190+opts.y;
        placed={pose,x,y,scale:opts.scale};
        assert.ok(Math.abs(opts.view[0]-opts.x+x)<1e-8);
        assert.ok(Math.abs(opts.view[1]-opts.y+y)<1e-8);
    };
    t.after(()=>{ world.CatRig.draw=draw; });
    for (const key of Object.keys(world.CatRig.COATS)) {
        for (const scale of [.55,1.16]) for (const x of [0,1023]) for(const y of [0,767]) {
            world.reset();
            placed=null;
            const data=world.updatePet(0,1/60,x,y,1024,768,key,scale,'',0,0,2);
            const {hotspot}=controller();
            assert.deepEqual([hotspot.x,hotspot.y],[x,y]);
            if (key==='spider' || key==='crab') {
                assert.ok(data[1]>25 && data[1]<999 && data[2]>25 && data[2]<767,key);
                continue;
            }
            for(const [a,b] of joints(placed))
                assert.ok(a>0 && a<1024 && b>0 && b<768,key+' corner '+[x,y]+' joint '+[a,b]);
        }
    }
});

// Compare the projected joints at the actual draw boundary, including the fraction
// of a point carried inside the rounded native window origin.
function joints({pose,x,y,scale}) {
    const model=world.CatRig.solve(pose);
    const feet=['legFL','legFR','legBL','legBR'].map(k=>model[k].foot);
    return [...model.tail,...feet,model.head,model.pelvis,model.chest].map(v=>{
        const q=world.CatRig.project(v);
        return [x+q.x*scale,y+q.y*scale];
    });
}
function trajectory(t) {
    const step=(start,duration)=>Math.max(0,Math.min(duration,t-start));
    const slow=step(.2,.8), dash=step(1,.5), turn=step(1.5,.7);
    return [400+76*slow+450*dash-360*turn,400+18*dash-45*turn];
}
test('coalesced samples preserve the rig’s tail and paws through acceleration, reversal and rest',t=>{
    world.CatRig.coat='black';
    world.CatClips.animal=world.CatRig.animal;
    const draw=world.CatRig.draw;
    t.after(()=>{ world.CatRig.draw=draw; });
    let rendered;
    world.CatRig.draw=(ctx,pose,opts)=>{
        const x=opts.x+ctx.data[1]-150, y=opts.y+ctx.data[2]-190;
        assert.ok(Math.abs(opts.view[0]-opts.x+x)<1e-8);
        assert.ok(Math.abs(opts.view[1]-opts.y+y)<1e-8);
        rendered={pose,x,y,scale:opts.scale};
    };
    for(const hz of [30,60,120]){
        world.reset();
        const model=world.CatController.create({x:400,y:400,scale:.95});
        model.setBounds(1200,800);
        const states=new Set();
        let last;
        for(let i=0;i<=4*hz;i++) {
            // Four OS events per frame. The global cursor may be ahead of the queue.
            let moving=false;
            for(let k=i===0?0:3;k>=0;k--){
                const time=(i-k/4)/hz;
                const [x,y]=trajectory(time);
                if(last && last[0]===x && last[1]===y)continue;
                model.pointerMove(x,y,time*1000);
                if(i){
                    world.movePointer(x,y,time*1000);
                    moving=true;
                }
                last=[x,y];
            }
            const ms=1000*i/hz, dt=1/hz;
            const expected=model.update(dt,ms);
            states.add(expected.state);
            const [x,y]=trajectory((i+(moving ? .2 : 0))/hz);
            world.updatePet(ms,dt,x,y,1200,800,'black',.95,'',0,0,2);
            const actual=joints(rendered);
            assert.equal(actual.length,20);
            for(const [k,[a,b]] of joints(expected).entries()){
                const [u,v]=actual[k];
                assert.ok(Math.hypot(a-u,b-v)<1e-6,`${hz} Hz frame ${i} joint ${k}`);
            }
        }
        assert.deepEqual([...states],['idle','walk','run','sit']);
    }
});
test('starting, replacing, cancelling and finishing previews do not snap the joints',()=>{
    const sample=vm.runInContext('() => displayed',world);
    const maxDelta=(a,b)=>{
        const next=joints(b);
        return Math.max(...joints(a).map(([x,y],i)=>Math.hypot(x-next[i][0],y-next[i][1])));
    };
    world.reset();
    frame(0,{x:599});
    for(const [ms,x,action] of [[16,599,'preview:sit'],[216,599,'preview:run'],[420,610,'']]){
        const before=sample();
        frame(ms,{x,action});
        assert.ok(maxDelta(before,sample())<1e-6,action);
        frame(ms+190,{x});
    }
    frame(650,{x:599,action:'preview:walk'});
    frame(950,{x:599});
    const mid=sample();
    frame(951,{x:601});
    assert.ok(maxDelta(mid,sample())<1,'small jitter must not flip the heading');
    frame(1369,{x:601});
    const last=sample();
    frame(1370,{x:601});
    assert.ok(maxDelta(last,sample())<1e-6);
    frame(1640,{x:601});
    assert.equal(vm.runInContext('transition',world),null);
});
test('trackpad events accumulate between frames without advancing the animation clock',()=>{
    world.reset();
    frame(0);
    for(let i=1;i<=8;i++)world.scrollPointer(0,15,i*2);
    assert.equal(inspect().state,'idle');
    assert.equal(frame(17).state,'roll');
    for(let i=2;i<100;i++)frame(i*1000/60,{dt:1/60});
    assert.notEqual(inspect().state,'roll');
});

test('all settings thumbnails draw from a cold start, including the call bubble', () => {
    for (const key of Object.keys(world.CatRig.COATS)) {
        const preview = vm.createContext({});
        for (const file of ['animals', 'Geometry', 'PetPatterns', 'PetModels', 'PetPresence', 'Appearance']) {
            vm.runInContext(fs.readFileSync(path.join(__dirname, '../macOS', file + '.js'), 'utf8'), preview);
        }
        for (const clip of ['meow', ...Object.keys(clips)]) {
            const data = preview.samplePet(key, clip, .43, 1, true, '', 1.5);
            assert.ok(data[0] > 5 && data.subarray(0, data[0]).every(Number.isFinite), key + ' ' + clip);
        }
    }
});

test('changing colour and shading can be undone without leaking into other presets', () => {
    const sample = (coat, shading, color) => {
        const data = world.samplePet(coat, 'sit', .76, 0, shading, color, 4);
        return data.slice(0, data[0]);
    };
    const black = sample('black', true, '');
    assert.notDeepEqual(sample('black', false, ''), black);
    assert.ok(sample('black', true, '#3366FF').includes(0x3366ff));
    sample('panda', true, '#773311');
    assert.deepEqual(sample('black', true, ''), black);
});

test('walk frame 3 matches measured landmarks on the eight public skeletons', () => {
    // Playground sprite sheet, Show bones, facing down left, frame 3/16.
    // Screen coordinates in the same 400 x 370 crop, without desktop sizing.
    const anchors = {
        black:     [[147,196],[166,243],[236,229],[173,110],[121,93],[253,69]],
        orange:    [[147,196],[166,243],[236,229],[173,110],[121,93],[253,69]],
        dog:       [[147,196],[166,243],[236,229],[211,239],[97,201],[261,129]],
        pug:       [[147,204],[166,251],[236,238],[205,213],[89,174],[246,224]],
        dachshund: [[129,230],[149,278],[252,251],[186,280],[91,248],[303,133]],
        golden:    [[146,196],[166,243],[237,230],[216,244],[94,203],[336,192]],
        hamster:   [[157,229],[180,257],[221,253],[194,196],[122,172],[275,242]],
        rabbit:    [[160,210],[180,252],[221,251],[202,100],[175,89],[268,260]]
    };
    const rig = world.CatRig;
    for (const [key, points] of Object.entries(anchors)) {
        world.samplePet(key,'walk',2/16,0,false,'',4);
        const pose = world.CatClips.clips.walk.pose(2/16,-Math.PI/4);
        pose.root.yaw -= Math.PI/4;
        const m = rig.solve(pose);
        const bones = [m.head,m.chest,m.pelvis,m.earL.tip,m.earR.tip,m.tail.at(-1)];
        for (const [i,[x,y]] of points.entries()) {
            const p = rig.project(bones[i]);
            const tolerance = 1.5;
            assert.ok(Math.hypot(p.x*3.01+199-x,p.y*3.01+316-y)<tolerance, key+' joint '+i);
        }
    }
});

test('every pet turns through eight headings with flat, lit and custom coats', () => {
    for (const key of Object.keys(world.CatRig.COATS)) {
        for (const [lit,color] of [[false,''], [true,''], [true,'#713B8C']]) {
            for(let i=0;i<8;i++) {
                const p=world.samplePet(key,'walk',2/16,0,lit,color,2,1,i*Math.PI/4);
                assert.ok(p[0]>5 && p.subarray(0,p[0]).every(Number.isFinite),key+' angle '+i);
                if (color) assert.ok(p.subarray(0,p[0]).includes(0x713b8c),key+' custom fur');
            }
        }
    }
});

const addedPets = [...fs.readFileSync(path.join(__dirname,'../macOS/Volume.swift'),'utf8')
    .matchAll(/Pet\("(\w+)"/g)].map(m=>m[1]).slice(12);
function petPose(key,clip,t) {
    world.CatRig.coat=key;
    world.CatClips.animal=world.CatRig.animal;
    return world.CatClips.clips[clip].pose(t,0);
}
const distance3D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('the new silhouettes have independent proportions and an unbroken controller pose',()=>{
    const shape = key=>{
        const {CatRig:rig,CatClips:lib} = world;
        assert.ok(Object.hasOwn(rig.COATS,key),key);
        rig.coat = key;
        lib.animal = rig.animal;
        return clip=>{
            const p = lib.clips[clip].pose(.125,0);
            const initial = JSON.stringify(p);
            const model = rig.solve(p);
            assert.equal(JSON.stringify(p),initial,key+' must not mutate a transition source');
            return model;
        };
    };
    const dimensions = new Set();
    for(const key of addedPets) {
        const m = shape(key)('walk');
        const signature = [m.head.y, m.head.z, m.earL.tip.x, m.earL.tip.y,
            m.legFL.foot.y, m.tail.at(-1).z, ...world.CatRig.DIM.skull].map(Math.round).join(',');
        assert.ok(!dimensions.has(signature), key+' has a duplicate silhouette');
        dimensions.add(signature);
    }
    const length = m=>m.tail.slice(1).reduce((sum,p,i)=>sum+
        Math.hypot(p.x-m.tail[i].x,p.y-m.tail[i].y,p.z-m.tail[i].z),0);
    assert.ok(length(shape('japaneseBobtail')('idle'))<20);
    assert.ok(length(shape('possum')('idle'))>50);
    assert.ok(shape('munchkin')('walk').chest.y<shape('bengal')('walk').chest.y-6);
    assert.ok(shape('scottishFold')('sit').earL.tip.y<shape('sphynx')('sit').earL.tip.y-12);
});

test('loops close at the same head, ear, paw and tail positions after a full turn',()=>{
    const rig=world.CatRig;
    for(const key of addedPets) for(const [name,clip] of Object.entries(world.CatClips.clips)) {
        if(!clip.loop) continue;
        function points(t) {
            const m=rig.solve(petPose(key,name,t));
            return [m.head,m.chest,m.pelvis,m.earL.tip,m.earR.tip,
                m.legFL.paw,m.legFR.paw,m.legBL.paw,m.legBR.paw,...m.tail];
        }
        const end=points(1-1e-7);
        for(const [i,p] of points(0).entries())
            assert.ok(distance3D(p,end[i])<.03,key+' '+name+' joint '+i);
    }
});

test('tail tips follow a reversal without snapping across the body at 30, 60 and 120 Hz',t=>{
    const rig=world.CatRig, draw=rig.draw;
    t.after(()=>{ rig.draw=draw; world.reset(); });
    let tip;
    rig.draw=(_,pose)=>{ tip=rig.solve(pose).tail.at(-1); };
    for(const key of addedPets) for(const hz of [30,60,120]) {
        world.reset();
        let last;
        for(let i=0;i<=1.5*hz;i++) {
            const time=i/hz, x=900-500*Math.abs(1-time);
            world.updatePet(time*1000,1/hz,x,500,3000,1600,key,.95,'',0,0,2);
            // Measure in the pet's frame, excluding translation of the window.
            // Allow the longest tails to sweep 28 model units per 60 Hz frame.
            if(last) assert.ok(distance3D(last,tip)*hz<28*60,key+' '+hz+' Hz frame '+i);
            last=tip;
        }
    }
});

test('fallen quadrupeds keep all four paws close to their own limb lengths',()=>{
    const rig=world.CatRig;
    for(const key of addedPets) {
        if(rig.ANIMALS[key].form) continue;
        for(const t of [.61,.65,.7,.75,.8]) {
            const m=rig.solve(petPose(key,'spinFall',t));
            for(const id of ['legFL','legFR','legBL','legBR']) {
                const {hip,paw}=m[id], d=rig.DIM;
                const length=id[3]==='F' ? d.upper+d.fore : d.thigh+d.shin;
                assert.ok(distance3D(hip,paw)<length+4,key+' '+id+' at '+t);
            }
        }
    }
});

test('tails slide along the floor through both landing and recovery',()=>{
    // A tail pointing straight into the floor can reverse its projected
    // direction between two otherwise identical poses. Sample each side
    // of floor contact more densely than the settings preview.
    for(const key of addedPets) for(const start of [.54,.82]) {
        let last;
        for(let i=0;i<180;i++) {
            const t=start+i/2000;
            const tip=world.CatRig.solve(petPose(key,'spinFall',t)).tail.at(-1);
            if(last) assert.ok(distance3D(last,tip)<4,key+' flipped tail at '+t);
            last=tip;
        }
    }
});

test('signature gestures are visible before the live controller puts the pet to bed',()=>{
    // A full four-second preview can show poses that a normal pause at
    // the pointer never reaches. Check the controller's actual dwell time.
    const gestures={
        scottishFold:p=>p.legFL.y>7 && p.legFR.y<1,
        japaneseBobtail:p=>p.legFR.y>38 && p.legFR.x< -21 && p.legFL.y<1,
        munchkin:p=>p.legFL.y>15 && p.legFR.y>15 && p.legFL.x-p.legFR.x<16,
        otter:p=>p.legFL.y>27 && p.legFR.y>27 && p.eyes.happy>.95,
        ragdoll:p=>p.eyes.open<.6 && p.head.roll>.25,
        britishShorthair:p=>p.eyes.open<.05,
        persian:p=>p.eyes.open<.05,
        capybara:p=>p.eyes.open<.05,
    };
    for(const [key,gesture] of Object.entries(gestures)) {
        world.CatRig.coat=key;
        world.CatClips.animal=world.CatRig.animal;
        const model=world.CatController.create({x:400,y:400,scale:.95});
        model.setBounds(1200,800);
        let seen=0;
        for(let i=0;i<180;i++){
            const {state,pose}=model.update(1/60,1000*i/60);
            if(state==='lieDown') break;
            if(gesture(pose)) seen++;
        }
        assert.ok(seen>=3,key+' gesture missing or too brief');
    }
});

test('the pads on short paws are visible when raised, hidden when planted or facing away',()=>{
    const pads=(clip,t,yaw)=>{
        const p=world.samplePet('munchkin',clip,t,0,false,'',2,1,yaw);
        return p.subarray(0,p[0]).includes(0xDA8586);
    };
    assert.ok(pads('pawBoth',.25,0) && pads('spinFall',.7,0));
    assert.ok(!pads('pawBoth',.25,Math.PI) && !pads('idle',.2,0));
});

test('toe pads lead each foot when waving and point towards the head after a fall',()=>{
    const appearance=vm.runInContext('appearance',world);
    const ctx=vm.runInContext('new Paths()',world);
    const project=world.CatRig.project;
    const direction=(from,to)=>{
        const a=project(from), b=project(to);
        return Math.atan2(b.y-a.y,b.x-a.x);
    };
    // Measure the actual direction from palm to middle toe after rotation.
    let angle, palm, pads;
    ctx.rotate=a=>{angle=a;};
    ctx.ellipse=function(x,y,w,h) {
        if (w===2.52 && h===1.92) palm=y;
        if (w===.97 && h===1.22 && x===0) pads.push(angle+Math.atan2(y-palm,0));
    };
    for (const key of ['lion','munchkin','borderCollie','giantPanda']) {
        appearance.configure(key,false,'');
        for (const [clip,t,count] of [['spinFall',.67,4],['spinFall',.78,4],['pawBoth',.25,2]]) {
            for (const yaw of [-.75,0,.75]) {
                const p=petPose(key,clip,t);
                p.root.yaw+=yaw;
                const resolved=appearance.resolve(p,clip), m=resolved.model;
                pads=[];
                ctx.start(0,0);
                appearance.draw(ctx,p,{resolved,state:clip,scale:1});
                const label=key+' '+clip+' '+t+' '+yaw;
                assert.equal(pads.length,count,label);
                pads.forEach((a,i)=>{
                    const leg=m[['legFL','legFR','legBL','legBR'][i]];
                    assert.ok(Math.cos(a-direction(leg.foot,leg.toe))>.999,label+' foot '+i);
                    if (clip==='spinFall')
                        assert.ok(Math.cos(a-direction(m.pelvis,m.chest))>.8,label+' reversed '+i);
                });
            }
        }
    }
});

test('birds alternate the two feet, frogs spring from both hind feet and eyes clear the shell',()=>{
    const rig=world.CatRig, lib=world.CatClips;
    function cycle(key,name) {
        rig.coat=key;
        assert.equal(rig.coat,key);
        lib.animal=rig.animal;
        return Array.from({length:32},(_,i)=>lib.clips[name].pose(i/32,0));
    }
    for(const key of ['penguin','duck']){
        const steps=cycle(key,'walk');
        assert.ok(steps.some(p=>p.legBL.y>4 && p.legBR.y===0));
        assert.ok(steps.some(p=>p.legBR.y>4 && p.legBL.y===0));
        assert.ok(steps.every(p=>Math.min(p.legBL.y,p.legBR.y)<.01));
    }
    const hops=cycle('frog','run');
    assert.ok(hops.some(p=>p.root.y>10) && hops.some(p=>p.root.y===0));
    assert.ok(hops.every(p=>p.legBL.y===p.legBR.y));
    const idle=cycle('hermitCrab','idle');
    for (const p of idle){
        const m=rig.solve(p);
        assert.ok(m.earL.tip.y>m.head.y+10 && m.earR.tip.y>m.head.y+10);
    }
    const scuttle=cycle('hermitCrab','walk');
    assert.ok(scuttle.every(p=>p.legFL.x>22 && p.legFR.x< -22),'pincers stay outside the cheeks');
    assert.ok(scuttle.some(p=>p.legFL.y-p.legFR.y>3),'pincers move in counterphase');
    for(const key of ['duck','penguin','hermitCrab','frog','axolotl','burgerHamster']){
        const maxRaise={hermitCrab:31,frog:38,axolotl:32,burgerHamster:41,duck:47,penguin:51};
        for(const side of ['Left','Right']) {
            const paw=cycle(key,'paw'+side).map(p=>p['legF'+side[0]]);
            const hit=paw[13];
            assert.ok(Math.max(...paw.map(q=>q.y))<=maxRaise[key],key+' overextended '+side);
            assert.ok(hit.z>37 && hit.y<6,key+' '+side+' does not reach the pointer');
        }
    }
});

test('wings, webbed feet, claws and short paws fold against the body during a fall',()=>{
    // The alternate forms replace the generic leg mesh. Inspect the actual
    // centres sent to the surface renderer, including toes and pincer tips.
    const limits={duck:[34,30],penguin:[33,33],frog:[34,38],axolotl:[32,30],
        hermitCrab:[34,30],burgerHamster:[25,26]};
    for (const [key,[front,rear]] of Object.entries(limits)) {
        const spec=world.CatRig.ANIMALS[key], original=spec.form;
        let seen;
        spec.form=(m,p,t,options)=>{
            const groups=original(m,p,t,options);
            for(const {part,list} of groups) {
                if(part<1 || part>4) continue;
                seen.add(part);
                const base=m.belly?.p || (part<3 ? m.chest : m.pelvis);
                for(const {p:v} of list) {
                    const d=Math.hypot(v.x-base.x,v.y-base.y,v.z-base.z);
                    assert.ok(d<=(part<3 ? front : rear),key+' extended limb '+part+' to '+d);
                }
            }
            return groups;
        };
        try {
            for(const phase of [.61,.65,.7,.75,.8]) {
                seen=new Set();
                world.samplePet(key,'spinFall',phase,0,false,'',1);
                assert.equal(seen.size,4,key+' missing a limb group');
            }
        } finally {
            spec.form=original;
        }
    }
});

test('the six alternate forms keep characteristic gestures and a travelling fin wave',()=>{
    const pose=petPose;
    const duck=pose('duck','idle',.14);
    assert.ok(duck.head.pitch>.4 && duck.legFL.y>duck.legFR.y+10);
    const penguin=pose('penguin','sit',.16);
    assert.ok(penguin.legFL.y>penguin.legFR.y+20);
    const frog=pose('frog','run',.095);
    assert.ok(frog.root.y===0 && frog.root.squash<pose('frog','run',0).root.squash);
    const crab=pose('hermitCrab','sit',.13);
    assert.ok(crab.legFL.x<22 && crab.legFR.x> -22);
    const hamster=pose('burgerHamster','idle',.16);
    assert.ok(hamster.legFL.y>18 && hamster.legFR.y>18);
    // The right paw crosses the centre line as the hamster starts spinning.
    const before=pose('burgerHamster','spinFall',.1145);
    const after=pose('burgerHamster','spinFall',.1146);
    assert.ok(distance3D(before.legFR,after.legFR)<.5);
    let previous;
    for(let i=0;i<=64;i++) {
        const tip=world.CatRig.solve(pose('axolotl','pawBoth',i/64)).tail.at(-1);
        if(previous) assert.ok(distance3D(previous,tip)<7,'fin snapped while tapping');
        previous=tip;
    }
    for (const name of ['walk','run']) {
        const phases=[0,.25,.5,.75].map(t=>pose('axolotl',name,t).tail.phase);
        for (let i=1;i<phases.length;i++)
            assert.ok(Math.abs(phases[i]-phases[i-1]-Math.PI/2)<.001,name+' fin phase');
    }
});

test('otters and axolotls trail their tails low during swats and stretches',()=>{
    const rig=world.CatRig, lib=world.CatClips;
    for (const key of ['axolotl','otter']) {
        rig.coat=key;
        lib.animal=rig.animal;
        for(const name of ['walk','run','pawLeft','pawRight','pawBoth','stretch','wake']) {
            for (let i=0;i<=32;i++) {
                const pose=lib.clips[name].pose(i/32,-Math.PI*.5);
                pose.root.yaw-=Math.PI*.5;
                const m=rig.solve(pose);
                const tip=m.tail.at(-1);
                assert.ok(tip.y<=m.pelvis.y+3,key+' '+name+' lifted tail at '+i);
                assert.ok(tip.y>=m.root.y+1,key+' '+name+' tail passed through floor at '+i);
            }
        }
    }
});

test('a long tail leaves the front of a resting head clear of an extra ear',()=>{
    const rig=world.CatRig, lib=world.CatClips;
    for (const key of ['scottishFold','britishShorthair','munchkin','bengal','sphynx','persian',
                       'ragdoll','wolf','borderCollie','tiger','lion','possum','otter']) {
        rig.coat=key;
        lib.animal=rig.animal;
        for(let i=0;i<24;i++) {
            const m=rig.solve(lib.clips.idle.pose(i/24,0)), head=rig.project(m.head);
            for(const joint of m.tail) {
                const pt=rig.project(joint);
                assert.ok(Math.abs(pt.x-head.x)>33 || pt.y>=head.y-16,key+' phase '+i);
            }
        }
    }
});

test('the busy ring above raised eyes retains all eight spokes while turning',()=>{
    const paths=vm.runInContext('samplePaths',world);
    const ellipse=paths.ellipse;
    let spokes;
    paths.ellipse=function(...args) {
        if(this.fillStyle==='#493943') spokes.push(args.slice(0,2));
        return ellipse.apply(this,args);
    };
    try {
        for(const key of ['frog','hermitCrab']) for(let i=0;i<16;i++) {
            spokes=[];
            world.samplePet(key,'loading',.35,0,true,'',2,1,i*Math.PI/8);
            assert.equal(spokes.length,8,key+' heading '+i);
            assert.ok(spokes.every(([x,y])=>Number.isFinite(x+y) && y< -25),key);
            spokes=[];
            world.samplePet(key,'idle',.35,0,true,'',2,1,i*Math.PI/8);
            assert.equal(spokes.length,0,'ring persisted after loading');
        }
    } finally { delete paths.ellipse; }
});

test('the penguin belly wraps around the side without painting through its back',()=>{
    const paths=vm.runInContext('samplePaths',world);
    const original=paths.fill;
    const areas=[];
    let points;
    paths.beginPath=function() {
        points=[];
        return Object.getPrototypeOf(paths).beginPath.call(this);
    };
    for(const method of ['moveTo','lineTo']) {
        paths[method]=function(x,y) {
            points.push([x,y]);
            return Object.getPrototypeOf(paths)[method].call(this,x,y);
        };
    }
    paths.fill=function(...args) {
        if (this.fillStyle==='#FFF9EB' && points.length) {
            const area=points.reduce((sum,[x,y],i)=>{
                const [u,v]=points[(i+1)%points.length];
                return sum+x*v-y*u;
            },0);
            areas.push(Math.abs(area)/2);
        }
        return original.apply(this,args);
    };
    try {
        let previous;
        for (let i=0;i<=24;i++) {
            areas.length=0;
            world.samplePet('penguin','idle',.2,0,false,'',2,1,i*Math.PI/24);
            const area=Math.max(0,...areas);
            if(i===0) assert.ok(area>950,'white bib missing from chest');
            if(i>=16) assert.ok(area<260,'bib visible from behind at '+i+' area='+area);
            if(previous!==undefined) assert.ok(Math.abs(area-previous)<250,'colour pop at '+i);
            previous=area;
        }
    } finally {
        for(const method of ['beginPath','moveTo','lineTo','fill']) delete paths[method];
    }
});

test('half-closed eyelids retain their pupil fill through taps, blinks and smiles',()=>{
    const appearance=vm.runInContext('appearance',world);
    const ctx=vm.runInContext('new Paths()',world);
    const fill=ctx.fill;
    let pupils=0, ink;
    ctx.fill=function(...args) {
        if (this.fillStyle===ink) pupils++;
        return fill.apply(this,args);
    };
    for(const key of ['orange','black','golden','ragdoll','bengal','sphynx','otter','tiger']) {
        appearance.configure(key,true,'');
        world.CatRig.coat=key;
        world.CatClips.animal=world.CatRig.animal;
        ink=world.CatRig.COATS[key].pupil;
        for (const [open,happy] of [[1,0],[.41,0],[.26,0],[.13,0],[0,0],[1,.6],[.65,.8],[1,1]]) {
            const pose=world.CatClips.clips.idle.pose(.08,0);
            pose.root.yaw=pose.head.yaw=0;
            Object.assign(pose.eyes,{open,happy,dizzy:0});
            pupils=0;
            ctx.start(0,0);
            appearance.draw(ctx,pose,{state:'idle',scale:1});
            assert.equal(pupils,open>0 && happy<1 ? 2 : 0,key+' open='+open+' happy='+happy);
        }
    }
});

test('catchlights fade continuously during closing blinks and smiles',()=>{
    const appearance=vm.runInContext('appearance',world);
    const ctx=vm.runInContext('new Paths()',world);
    const ellipse=ctx.ellipse;
    let shine;
    ctx.ellipse=function(x,y,w,h,...args) {
        if (this.fillStyle==='#FFFFFF' && w===.96 && h===1.36) shine.push(this.globalAlpha);
        return ellipse.call(this,x,y,w,h,...args);
    };
    for(const key of ['orange','ragdoll','tiger']) {
        appearance.configure(key,true,'');
        world.CatRig.coat=key;
        world.CatClips.animal=world.CatRig.animal;
        for(const expression of ['blink','smile']) {
            const pose=world.CatClips.clips.idle.pose(.08,0);
            pose.root.yaw=pose.head.yaw=0;
            let last=1;
            for(let i=0;i<=16;i++) {
                const fraction=i/16;
                pose.eyes.open=expression==='blink' ? 1-fraction : 1;
                pose.eyes.happy=expression==='smile' ? fraction : 0;
                shine=[];
                ctx.start(0,0);
                appearance.draw(ctx,pose,{state:'idle',scale:1});
                const level=Math.max(0,...shine);
                assert.ok(last>=level && last-level<.21,key+' '+expression+' step '+i);
                last=level;
            }
            assert.equal(last,0);
        }
    }
});

test('tracking the pointer preserves both iris colours on either side of a blink',()=>{
    const paths=vm.runInContext('samplePaths',world);
    const fill=paths.fill;
    const colours=[];
    paths.fill=function(...args) {
        colours.push(this.fillStyle);
        return fill.apply(this,args);
    };
    try {
        for(const key of ['japaneseBobtail','persian','borderCollie']) {
            const coat=world.CatRig.COATS[key];
            for(const x of [-.7,0,.7]) for(const phase of [.385,.4,.415,.75]) {
                colours.length=0;
                world.samplePet(key,'sit',phase,0,true,'',4,1,-Math.PI/4,false,x,.25,0,0,true);
                for(const iris of [coat.eyeL||coat.eye,coat.eyeR||coat.eye]) {
                    assert.equal(colours.includes(iris),phase!==.4,key+' '+iris+' gaze at '+phase);
                }
            }
        }
    } finally {
        delete paths.fill;
    }
});

test('the seated preview follows the pointer independently of head rotation and thumbnails',()=>{
    const view=(key,x,y,yaw,pitch,clip='sit',transition=1)=>{
        const data=world.samplePet(key,clip,.75,0,true,'',4,transition,-Math.PI/4,false,
                                   x,y,yaw,pitch,true);
        const frame=data.slice(0,data[0]);
        assert.ok(frame.length>5 && frame.every(Number.isFinite),key);
        return frame;
    };
    for(const key of ['black','orange','fox','panda',...Object.keys(world.CatRig.COATS).slice(12)]){
        const neutral=()=> {
            const data=world.samplePet(key,'sit',.75,0,true,'',4);
            return data.slice(0,data[0]);
        };
        const before=neutral();
        assert.notDeepEqual(view(key,-1,0,0,0),view(key,1,0,0,0));
        assert.notDeepEqual(view(key,0,1,0,0),view(key,0,-1,0,0));
        assert.notDeepEqual(view(key,0,0,-1,0),view(key,0,0,1,0));
        view(key,.8,.6,.8,.6,'pawLeft',.4);
        assert.deepEqual(neutral(),before);
    }
});

test('profile gait keeps the near eye visible and a fall draws both spirals from eight headings', () => {
    // Observe emitted strokes, including the rig's depth test, rather than
    // just checking whether the animation requested the dizzy expression.
    const paths = vm.runInContext('samplePaths', world);
    const methods = ['beginPath','lineTo','stroke','ellipse'];
    let lines, spirals, eyes;
    for (const name of methods) {
        const original = paths[name];
        paths[name] = function(...args) {
            if (name==='beginPath') lines = 0;
            if (name==='lineTo') lines++;
            if (name==='stroke' && this.globalAlpha>.75) {
                if (lines===30 || lines===44) spirals++;
                if (lines===25 || lines===39) eyes++;
            }
            if (name==='ellipse' && args[2]===4.1 && this.globalAlpha>.75) eyes++;
            return original.apply(this,args);
        };
    }
    try {
        const pets = Object.keys(world.CatRig.COATS);
        assert.equal(pets.length, 36);
        for (const pet of pets) for (const lit of [false,true]) {
            for (let bearing=0; bearing<8; ++bearing) {
                spirals = 0;
                world.samplePet(pet,'spinFall',.68,0,lit,'',lit?4:2,1,bearing*Math.PI/4);
                assert.ok(spirals>=2,pet+' fall '+bearing+' lit='+lit+' spirals='+spirals);
            }
            for (const side of [-1,1]) for (const clip of ['walk','run']) {
                eyes = 0;
                world.samplePet(pet,clip,.25,0,lit,'',lit?4:2,1,side*Math.PI/2);
                assert.ok(eyes>=1,pet+' '+clip+' side='+side+' lit='+lit);
            }
        }
    } finally {
        for (const name of methods) delete paths[name];
    }
});

test('spider and crab turn as a pair of eyes, retaining both eye backs when facing away', () => {
    const paths = vm.runInContext('samplePaths', world);
    const ellipse = paths.ellipse;
    let pupils, backs;
    paths.ellipse = function(x, y, rx, ry, ...rest) {
        if (this.fillStyle === '#25172C' && ry > 3) pupils.push([x, this.globalAlpha]);
        if (rx === 6.6 && ry === 7.4) backs.push([x, y, this.globalAlpha]);
        return ellipse.call(this, x, y, rx, ry, ...rest);
    };
    try {
        for (const pet of ['crab','spider']) for (const lit of [true,false]) {
            for (const clip of ['walk','run','idle']) for (let deg = -180; deg <= 180; deg += 4) {
                pupils = []; backs = [];
                world.samplePet(pet, clip, .25, 0, lit, '', 2, 1, deg*Math.PI/180);
                const label = pet+' '+clip+' '+deg;
                assert.equal(backs.length, 2, label+' sockets');
                assert.ok(backs[1][0]-backs[0][0] >= 12 && backs.every(p=>p[2]===1), label);
                assert.ok(pupils.length === 0 || pupils.length === 2, label+' unpaired pupil');
                if (pupils.length) assert.equal(pupils[0][1], pupils[1][1], label);
                if (Math.abs(deg) <= 90) assert.equal(pupils.length, 2, label);
                if (Math.abs(deg) >= 150) {
                    assert.equal(pupils.length, 0, label);
                    assert.ok(backs.every(p=>p[1] < -12), label+' raised backs');
                }
            }
        }
    } finally {
        delete paths.ellipse;
    }
});

test('full-screen gestures articulate all 36 pets and can reverse without changing the live pose',()=>{
    const gesture = vm.runInContext('presencePose',world);
    const signatures = new Set();
    for (const key of Object.keys(world.CatRig.COATS)) {
        world.reset();
        frame(0,{coat:key});
        const source = vm.runInContext('displayed',world);
        const before = JSON.stringify(source);
        const sample = t=>gesture(source,key,t);
        assert.equal(sample(0),source,key);
        const mid = JSON.stringify(sample(.44));
        let previous=source;
        for (let i=1;i<=40;i++) {
            const current = sample(i/40);
            const {root,head,shadow}=current.pose;
            assert.ok(current.scale>=source.scale*.6 && current.scale<=source.scale*1.08,key);
            assert.ok(Math.abs(root.y-previous.pose.root.y)<6,key+' vertical jump');
            assert.ok(Math.abs(head.y-previous.pose.head.y)<5,key+' head jump');
            assert.ok(Math.abs(root.roll-previous.pose.root.roll)<.17,key+' roll');
            assert.ok(shadow.alpha>=0 && shadow.alpha<=1,key);
            for (const joint of Object.values(current.pose)) {
                for (const value of Object.values(joint)) assert.ok(Number.isFinite(value),key);
            }
            previous=current;
        }
        assert.equal(JSON.stringify(sample(.44)),mid,key+' interruption');
        assert.equal(JSON.stringify(source),before,key+' controller mutation');
        const neutral = {...source,pose:world.CatPose.rest(),scale:1};
        const pose = gesture(neutral,key,.44).pose;
        assert.notDeepEqual(pose.head,neutral.pose.head,key);
        signatures.add(JSON.stringify(pose));
    }
    assert.equal(signatures.size,36,'each animal has its own joint motion');
});

test('retreat changes geometry without leaving residual offsets, effects or sleep flags',()=>{
    for (const key of Object.keys(world.CatRig.COATS)) {
        function run(active) {
            world.reset();
            return [0,.34,.67,.95,.32,0].map((u,i)=>{
                const p=world.updatePet(i*20,.02,400,400,1200,800,key,1.16,'',0,0,2,false,active?u:0);
                const result=p.slice(0,p[0]);
                assert.ok(result.every(Number.isFinite),key+' invalid position');
                return result;
            });
        }
        const control=run(false), animated=run(true);
        for (const i of [0,5]) assert.deepEqual(animated[i],control[i],key+' visible');
        for (const i of [1,2,3,4]) assert.notDeepEqual(animated[i],control[i],key+' retreat');
    }
});

test('long muzzles and tail plumes stay inside the screen without jumping when effects appear',t=>{
    const draw = world.CatRig.draw;
    t.after(()=>{world.CatRig.draw=draw;});
    world.CatRig.draw = ()=>{};
    const controller=vm.runInContext('() => displayed',world);
    for(const key of ['black','dachshund','golden','axolotl','frog','hermitCrab']) {
        world.reset();
        let last;
        for (let i=0;i<110;i++) {
            const action=({9:'left',29:'both',55:'up'})[i]||'';
            const data=world.updatePet(i*1000/30,1/30,0,0,1024,768,key,1.16,action,0,0,2,i>98);
            if (!i && key==='dachshund') {
                const {pose,scale}=controller();
                const model=world.CatRig.solve(pose);
                assert.ok(data[1]+scale*(model._.hp(0,-4.4,42.4).x-4)>0,'nose tip');
            }
            if (last) {
                const offset=Math.max(Math.abs(data[1]-last[0]),Math.abs(data[2]-last[1]));
                assert.ok(offset<=15,key+' '+i+' moves '+offset);
            }
            last=[data[1],data[2]];
        }
    }
    world.reset();
    const data=world.updatePet(0,1/30,1023,0,1024,768,'golden',1.16,'',0,0,2);
    const {pose,scale}=controller();
    const plume=world.CatRig.solve(pose).tail.at(-1);
    assert.ok(data[1]+scale*(plume.x+20)<1024,'tail plume');
});
