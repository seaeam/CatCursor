const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Run the shipped rig and path encoder, including their actual timing and gesture thresholds.
const world = vm.createContext({});
for (const file of require('../scripts/pet-sources.cjs')) {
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
test('moving out of a tray sleep preview starts a wake, including before auto-sleep',()=>{
    world.reset();
    frame(0,{action:'preview:sleep'});
    for(let i=1;i<=20;i++) frame(i*1000/30);
    const moving=frame(700,{x:440});
    assert.equal(moving.preview,undefined);
    assert.equal(moving.state,'wake');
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
        for (const file of require('../scripts/pet-sources.cjs')) {
            vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), preview);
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

const allPets = [...fs.readFileSync(path.join(__dirname,'../macOS/Volume.swift'),'utf8')
    .matchAll(/Pet\("(\w+)"/g)].map(m=>m[1]);
const addedPets = allPets.slice(12);
function petPose(key,clip,t) {
    world.CatRig.coat=key;
    world.CatClips.animal=world.CatRig.animal;
    return world.CatClips.clips[clip].pose(t,0);
}
const distance3D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('each pet finishes waking in place before following a fast or accelerating pointer',()=>{
    const lengths=new Set();
    for(const key of allPets) for(const hz of [30,60,120]) {
        const standing=petPose(key,'idle',0);
        const model=world.CatController.create({x:400,y:400,scale:.95});
        model.setBounds(1800,900);
        let start;
        for(let i=0;i<110;i++) start=model.update(.05,i*50);
        assert.equal(start.state,'sleep',key);
        // One point of movement, then a second fast sweep, must change
        // speed without restarting the stretch or skipping its last pose.
        const delay=hz===60 ? 0 : .4;
        let last=start, count=0, ran=false;
        for(let i=0;i<hz*2;i++) {
            const t=i/hz, ms=5500+t*1000, x=t<delay ? 401 : 840+Math.min(180,(t-delay)*750);
            model.pointerMove(x,400,ms);
            const frame=model.update(1/hz,ms);
            const label=key+' '+hz+' Hz '+i;
            if(frame.state==='wake') {
                assert.equal(count++,i,label+' restarted');
                assert.ok(Math.hypot(frame.x-start.x,frame.y-start.y)<.01,label+' slid in bed');
                assert.ok(Math.abs(frame.pose.head.y-last.pose.head.y)<15,label+' head snapped');
            } else if(last.state==='wake') {
                assert.ok(last.pose.eyes.open>.9 && last.pose.fx.zzz===0,label+' still asleep');
                assert.ok(Math.abs(last.pose.head.y-standing.head.y)<2,label+' never got up');
            }
            ran ||= frame.state==='run';
            last=frame;
        }
        assert.ok(count/hz>=.58+delay*.5 && count/hz<=1.05+delay,key+' '+hz+' Hz '+count);
        if(!delay) lengths.add(count);
        assert.ok(ran && Math.abs(last.x-1020)<65,key+' missed pointer');
    }
    assert.ok(lengths.size>=6,'quick wakes must keep individual timings');
});

test('standing and sitting keep the ear flicks even when the body uses its neutral key',()=>{
    for(const key of ['black','orange']) {
        for(const t of [65/120,72/120]) {
            const p=petPose(key,'idle',t);
            assert.ok(p.earL.splay>.26 && p.earL.pitch>.14,key+' standing twitch '+t);
            assert.equal(p.earR.splay,0);
        }
        assert.equal(petPose(key,'idle',.57).earL.splay,0,key+' release');
        assert.ok(petPose(key,'sit',.70).earR.splay>.36,key+' seated twitch');
    }
    // The desktop leaves sit for lieDown well before the late preview flick.
    for(const key of allPets) {
        if(['axolotl','frog','duck','penguin','crab','hermitCrab','spider'].includes(key)) continue;
        petPose(key,'idle',0);
        const m=world.CatController.create({x:700,y:400,scale:.95});
        m.setBounds(1600,900);
        const angles=[];
        for(let i=0;i<132;i++) {
            m.pointerMove(700,400,i*1000/60);
            const frame=m.update(1/60,i*1000/60);
            if(frame.state==='sit') angles.push(frame.pose.earL.splay);
        }
        assert.ok(Math.max(...angles)-Math.min(...angles)>.2,key+' ears stayed still after stopping');
        // A custom ear shape can ignore its joint even when the angles change.
        const listening=petPose(key,'sit',.164);
        const tip=world.CatRig.solve(listening).earL.tip;
        listening.earL.pitch=0;
        listening.earL.splay=0;
        const neutral=world.CatRig.solve(listening).earL.tip;
        assert.ok(distance3D(tip,neutral)>.1,key+' ear geometry did not follow the joint');
    }
});

test('cat stripes can be tinted, hidden and restored without changing the original coat',()=>{
    for(const key of ['black','orange','scottishFold','japaneseBobtail','britishShorthair','munchkin',
                      'ragdoll','bengal','sphynx','persian']) {
        const sample=style=>{
            const data=world.samplePet(key,'sit',.15,0,true,style,2);
            return data.slice(0,data[0]);
        };
        const original=sample(''), plain=sample('#986131|off');
        assert.notDeepEqual(sample('#986131|auto'),plain,key+' match fur');
        assert.ok(sample('#986131|#5212A1').includes(0x5212a1),key+' custom pattern');
        assert.deepEqual(sample('#986131|off'),plain,key+' hide pattern');
        assert.deepEqual(sample(''),original,key+' restore original');
    }
});

test('every action has a distinct performance for each pet, independent of colour and proportions',()=>{
    // Compare motion relative to frame zero, before applying the breed's
    // dimensions. Ignore the face, the tail, the spinner and other effects.
    const joints=['root','head','chest','pelvis','earL','earR','legFL','legFR','legBL','legBR'];
    const angular=new Set(['roll','pitch','yaw','splay','curl']);
    for(const name of Object.keys(clips)) {
        const seen=new Map();
        for(const key of allPets) {
            const start=petPose(key,name,0), motion=[];
            for(let i=1;i<=16;i++) {
                const pose=petPose(key,name,i/17);
                for(const joint of joints) for(const channel in start[joint]) {
                    if(channel==='reach' || channel==='slide') continue;
                    const delta=pose[joint][channel]-start[joint][channel];
                    const units=channel==='squash' ? 60 : angular.has(channel) ? 23 : 2;
                    motion.push(Math.round(units*delta));
                }
            }
            assert.ok(motion.every(Number.isFinite) && motion.some(Boolean),key+' '+name);
            const signature=motion.join(',');
            assert.ok(!seen.has(signature),key+' repeats '+seen.get(signature)+' in '+name);
            seen.set(signature,key);
        }
    }
});

test('bounding animals lift their shoulders without pulling planted toes off the floor',()=>{
    const feet=['legFL','legFR','legBL','legBR'];
    for(const key of ['dog','golden','jackRussell','japaneseBobtail','munchkin','bengal',
        'hamster','burgerHamster','rabbit']) {
        const planted=new Set();
        let peak=0, low=Infinity;
        for(let i=0;i<96;i++) {
            const p=petPose(key,'run',i/96);
            const m=world.CatRig.solve(p);
            peak=Math.max(peak,p.head.y+p.root.y);
            low=Math.min(low,p.head.y+p.root.y);
            for(const leg of feet) {
                if(p[leg].y>1e-6) continue;
                planted.add(leg);
                assert.ok(p.root.y<.01 && m[leg].paw.y<5,key+' '+leg+' at '+i);
            }
        }
        // The burger hamster holds its bun with both front paws.
        const support=key==='burgerHamster' ? ['legBL','legBR'] : feet;
        assert.deepEqual(planted,new Set(support),key);
        assert.ok(peak-low>4,key);
    }
});

test('side rolls turn over the flank while forward rolls turn over the shoulders',()=>{
    const flank=['orange','ragdoll','pug','dachshund','panda','otter','capybara','giantPanda'];
    for(const key of allPets) {
        const {pitch,roll}=petPose(key,'roll',.5).root;
        const up=flank.includes(key) ? roll : pitch;
        const along=flank.includes(key) ? pitch : roll;
        assert.ok(Math.cos(up)<-.85 && Math.cos(along)>.9,key);
    }
});

test('bobtails bound upwards and Bengals extend forward with a low gaze',()=>{
    const rig=world.CatRig;
    const bob=rig.solve(petPose('japaneseBobtail','run',.37));
    const bengal=rig.solve(petPose('bengal','run',.37));
    assert.ok(bob.head.y>bengal.head.y+10);
    assert.ok(bengal.head.z-bengal.pelvis.z>bob.head.z-bob.pelvis.z+10);
});

test('the brown pup bows after a tap and the retriever offers the paw back',()=>{
    const rig=world.CatRig;
    for(const action of ['pawLeft','pawRight','pawBoth']) {
        const pup=rig.solve(petPose('dog',action,.74));
        const golden=rig.solve(petPose('golden',action,.74));
        assert.ok(pup.pelvis.y>pup.chest.y+8 && Math.max(pup.legFL.paw.y,pup.legFR.paw.y)<5);
        const offer=action==='pawLeft' ? golden.legFL : golden.legFR;
        assert.ok(golden.chest.y>golden.pelvis.y+7 && offer.paw.y>golden.chest.y);
    }
});

test('a swat reaches the pointer on the impact frame and a stretch retains the yarn height',()=>{
    const lib=world.CatClips;
    for(const key of allPets) {
        petPose(key,'idle',0);
        for(const [name,sides] of [['pawLeft','L'],['pawRight','R'],['pawBoth','LR']]) {
            const clip=lib.clips[name];
            for(const yaw of [-Math.PI/2,0,Math.PI/2]) {
                const p=clip.pose(clip.hit,yaw);
                for(const side of 'LR') {
                    const hit=sides.includes(side);
                    const label=key+' '+name+' '+side;
                    assert.equal(p.chest.reach,1,label);
                    assert.equal(p.fx['impact'+side],Number(hit),label);
                    if(!hit) continue;
                    const x=(side==='L'?1:-1)*(sides.length===2 ? 7.5 : 5);
                    assert.ok(distance3D(p['legF'+side],{x,y:0,z:40})<1e-5,label);
                }
            }
        }
        for(const height of [0,17,34]) for(const t of [.1,.45,.84]) {
            const p=lib.stretchAt(t,height);
            for(const q of [p.legFL,p.legFR])
                assert.ok(Math.hypot(q.y-height,q.z-40)<1e-5,key+' stretch '+t);
        }
    }
});

test('a long stride cannot trigger the reach or slide used for pointer gestures',()=>{
    const rig=world.CatRig;
    for(const key of ['otter','munchkin','burgerHamster','axolotl','duck','penguin']) {
        for(const name of ['walk','run']) for(let i=0;i<24;i++) {
            const p=petPose(key,name,i/24);
            const {head,chest}=rig.solve(p);
            // The live solver independently plants contact points and
            // stretches fast strides. Only the intended pose moves the torso.
            p.legFL.z=p.legFR.z=40;
            p.legBL.z=p.legBR.z=-22;
            const moved=rig.solve(p);
            assert.ok(distance3D(moved.head,head)<1e-6,key+' head '+name);
            assert.ok(distance3D(moved.chest,chest)<1e-6,key+' chest '+name);
        }
    }
    const walk=petPose('penguin','walk',.15), run=petPose('penguin','run',.15);
    const tap=petPose('penguin','pawBoth',.4);
    for(const f of [.25,.5,.75]) {
        const {chest}=world.CatPose.lerp(run,tap,f);
        assert.equal(chest.reach,f);
        assert.equal(chest.slide,1-f);
        assert.equal(world.CatPose.lerp(walk,run,f).chest.slide,f);
    }
});

test('the live voice and drag overlays use the same movement as their previews',()=>{
    const lib=world.CatClips;
    for(const key of allPets) for(const t of [.16,.47,.75]) {
        const p=petPose(key,'idle',0);
        const untouched=JSON.stringify(p);
        lib.scream(p,lib.meowAt(t),1,t*lib.clips.meow.duration);
        assert.deepEqual(p,petPose(key,'meow',t),key+' voice');
        assert.deepEqual(lib.stretchAt(t,0),petPose(key,'stretch',t),key+' drag');
        assert.equal(JSON.stringify(petPose(key,'idle',0)),untouched,key+' cached pose');
    }
});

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

test('loops and one-shot clips meet at the same head, ear, paw and tail positions',()=>{
    const rig=world.CatRig;
    const appearance=vm.runInContext('appearance',world);
    // Switch pet first on every sample pair. The very first pose after a
    // switch must not read the dimensions from the previous rig.solve().
    for(const [name,clip] of Object.entries(world.CatClips.clips)) for(const key of allPets) {
        function points(action,t,yaw) {
            const p=petPose(key,action,t);
            p.root.yaw+=yaw;
            const m=appearance.resolve(p,action).model;
            return [m.head,m.chest,m.pelvis,m.earL.tip,m.earR.tip,
                m.legFL.paw,m.legFR.paw,m.legBL.paw,m.legBR.paw,...m.tail];
        }
        function joins(t,other,yaw) {
            const current=points(name,t,yaw), target=points(other,0,yaw);
            for(const [i,p] of current.entries()) {
                // At .26 the paws have reached the seat but the Playground
                // tail is still folding. Test its continuity across the key.
                if (i>=9 && name==='lieDown' && t===.26) continue;
                // The first vocal sample includes a sub-unit tail accent.
                const limit=i>=9 && name==='meow' && !t ? .55 : .03;
                assert.ok(distance3D(p,target[i])<limit,key+' '+name+' at '+t+' joint '+i);
            }
        }
        for(const yaw of [0,-Math.PI/2]) {
            joins(1-1e-7,clip.loop ? name : clip.next,yaw);
            if(!clip.loop) joins(0,name==='wake' ? 'sleep' : 'idle',yaw);
            if(name==='lieDown') {
                joins(.26,'sit',yaw);
                const before=points(name,.26-1e-7,yaw), after=points(name,.26+1e-7,yaw);
                for(let i=9;i<before.length;i++)
                    assert.ok(distance3D(before[i],after[i])<.03,key+' tail jumped at the sit key');
            }
        }
    }
});

test('changing the live action label alone cannot rotate a joint during a transition',()=>{
    const appearance=vm.runInContext('appearance',world);
    for(const key of allPets) {
        const p=petPose(key,'idle',0);
        p.root.yaw=Math.PI/2;
        const neutral=appearance.resolve(p,'idle').model;
        for(const name of Object.keys(clips)) {
            const other=appearance.resolve(p,name).model;
            assert.ok(distance3D(neutral.earL.tip,other.earL.tip)<1e-6,key+' '+name);
            assert.ok(distance3D(neutral.pelvis,other.pelvis)<1e-6,key+' '+name);
        }
    }
});

test('tail tips follow a reversal without snapping across the body at 30, 60 and 120 Hz',t=>{
    const rig=world.CatRig, draw=rig.draw;
    t.after(()=>{ rig.draw=draw; world.reset(); });
    let tip;
    rig.draw=(_,pose)=>{ tip=rig.solve(pose).tail.at(-1); };
    for(const key of allPets) for(const hz of [30,60,120]) {
        if(key==='spider' || key==='crab') continue; // drawn without a tail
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

test('the dizzy turn steps on alternating diagonals through the original three revolutions',()=>{
    // 1.1.1 landmarks in rig units, before the individual landing and recoil.
    // Keep the bearing with each footfall: the paws must not turn on a separate clock.
    const steps=[
        // time, yaw, front L/R and back L/R heights, left front x/z and curl
        [.12,4.3648,10.19,0,0,8.29,6.82,22.42,.65],
        [.25,13.9969,0,11.32,11.95,0,11.16,20.80,0],
        [.40,6*Math.PI,0,12.75,4.68,2.96,17.23,16.13,0],
    ];
    for(const key of allPets) for(const [t,yaw,fl,fr,bl,br,x,z,curl] of steps) {
        const p=petPose(key,'spinFall',t);
        const label=key+' at '+t;
        assert.ok(Math.abs(p.root.yaw-yaw)<.001,label+' bearing');
        assert.equal(p.root.y,0,label+' left the floor');
        assert.equal(p.root.squash,1,label+' changed the step radius');
        const bird=key==='duck'||key==='penguin';
        const scale=bird ? .42 : 1;
        assert.ok(Math.abs(p.legBL.y-bl*scale)<.01 && Math.abs(p.legBR.y-br*scale)<.01,label+' hind feet');
        if (bird || key==='hermitCrab') continue; // wings and pincers
        assert.ok(Math.abs(p.legFL.y-fl)<.01 && Math.abs(p.legFR.y-fr)<.01,label+' forefeet');
        const offset=key==='burgerHamster' ? 3 : 0;
        assert.ok(Math.abs(p.legFL.x-x-offset)<.01 && Math.abs(p.legFL.z-z)<.01 &&
            Math.abs(p.legFL.curl-curl)<.01,label+' front paw arc');
    }
});

test('after the last dizzy step the body tips once and rolls smoothly through shoulder contact',()=>{
    for(const key of allPets) {
        const roll=t=>petPose(key,'spinFall',t).root.roll;
        const side=Math.sign(roll(.65));
        let angle=side*roll(.44), speed, contact=false;
        // Sample at 3.6 ms intervals so a single stalled frame cannot hide
        // between the preview frames, even for an early or late landing.
        for(let i=441;i<=610;i++) {
            const next=side*roll(i/1000), step=next-angle;
            if(i<=510) assert.ok(step>0,key+' reversed the stumble at '+i);
            if(next>65*Math.PI/180 && next<118*Math.PI/180) {
                contact=true;
                assert.ok(step>.01 && Math.min(step,speed)>.8*Math.max(step,speed),
                    key+' interrupted the roll at '+i);
            }
            angle=next;
            speed=step;
        }
        assert.ok(contact,key+' missed the landing');
    }
});

test('crab and spider alternate the extra legs with the dizzy steps',t=>{
    const paths=vm.runInContext('samplePaths',world);
    const appearance=vm.runInContext('appearance',world);
    const curve=paths.quadraticCurveTo;
    const tips=[];
    paths.quadraticCurveTo=function(...args) {
        tips.push(args[3]);
        return curve.apply(this,args);
    };
    t.after(()=>{ delete paths.quadraticCurveTo; });
    for(const key of ['crab','spider']) {
        function footHeightDifference(at) {
            const p=petPose(key,'spinFall',at);
            // Legs are drawn back to front, with two curves per spider
            // leg. Compare legs 2 and 1 without the tilt of the shell.
            p.root.roll=p.head.roll=p.root.yaw=0;
            tips.length=0;
            paths.start(0,0);
            appearance.draw(paths,p,{state:'spinFall',scale:1});
            return key==='crab' ? tips[0]-tips[1] : tips[3]-tips[5];
        }
        assert.ok(Math.abs(footHeightDifference(.12)-1.41)<.01,key+' first step');
        assert.ok(Math.abs(footHeightDifference(.20)+5.32)<.01,key+' next step');
    }
});

test('fallen quadrupeds keep all four paws close to their own limb lengths',()=>{
    const rig=world.CatRig;
    for(const key of allPets) {
        rig.coat=key;
        if(key==='crab' || key==='spider' || rig.ANIMALS[rig.animal].form) continue;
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
    for(const key of allPets) for(const start of [.42,.54,.82]) {
        if(key==='crab' || key==='spider') continue;
        let last;
        for(let i=0;i<180;i++) {
            const t=start+i/2000;
            const tip=world.CatRig.solve(petPose(key,'spinFall',t)).tail.at(-1);
            if(last) assert.ok(distance3D(last,tip)<4,key+' flipped tail at '+t);
            last=tip;
        }
    }
});

test('after a half-second pause pets walk to the upper right and stay there through sleep',()=>{
    // A captured trajectory exercises braking, the optional turn, paw locks
    // and the controller's real dwell times. The clip preview is longer.
    for (const key of allPets) for (const sign of [-1,1]) {
        petPose(key,'idle',0);
        const model=world.CatController.create({x:1600-740*sign,y:700,scale:.95});
        model.setBounds(3200,1800);
        const first={};
        let previousX;
        for (let i=-60;i<=232;i++) {
            const u=Math.min(0,i/60), ms=(i+60)*1000/60;
            model.pointerMove(1600+740*sign*u,955.3+255.3*u,ms);
            const {state,pose:p,x,y}=model.update(1/60,ms);
            const label=key+' '+sign+' at '+i;
            if (i>=24 && i<=29) assert.equal(state,'idle',label+' skipped pause');
            if (i===29) assert.ok((1600-x)*sign>25,label+' approach');
            if (i>=31 && i<=56) assert.equal(state,sign===1 ? 'walk' : 'idle',label);
            if (i>=31 && i<=94) {
                assert.ok(Math.abs(x-previousX)<2,label+' jumped across pointer');
                if (sign===-1) assert.ok(Math.abs(x-previousX)<.01,label+' already in place');
            }
            previousX=x;
            if (i>=94 && i<=130) assert.equal(state,'sit',label+' did not settle');
            if (i>=94) assert.ok(x>1625 && y<947 && p.root.yaw<-.5,label+' missed upper right');
            if (i===232) {
                assert.equal(state,'sleep',label);
                if (['black','fox','sphynx','tiger','spitz'].includes(key)) {
                    assert.ok(p.head.yaw>.4 && p.tail.side>.8,
                        label+' turned away from its own tail');
                }
            }
            if (i<29 || i>130) continue;
            assert.ok(p.root.y<.01 && p.mouth.open<.3,label+' jumped or panted');
            if (state==='walk' || i>56 && i<112) continue;
            const start=first[state]??=p;
            assert.ok(distance3D(p.head,start.head)<4.8,label+' bobbed its head');
            assert.ok(Math.abs(p.head.roll-start.head.roll)<.24,label+' shook its head');
            // Compare to the animal's own stance. A resting wing or a paw
            // clasped against the chest is already well above the floor.
            for(const arm of ['legFL','legFR'])
                assert.ok(Math.abs(p[arm].y-start[arm].y)<8,label+' waved '+arm);
        }
    }
});

test('the walk around the pointer finishes once from every approach and refresh rate',()=>{
    for(const key of ['black','britishShorthair','spitz','penguin','fox','otter']) {
        petPose(key,'idle',0);
        const scale=.95*world.CatRig.ANIMALS[world.CatRig.animal].scale;
        for(const [speed,hz] of [[64,30],[190,60],[720,120]]) {
            for(const angle of [0,90,143,180,-106,-40]) {
                const dx=speed*Math.sin(angle*Math.PI/180),dy=speed*Math.cos(angle*Math.PI/180);
                const model=world.CatController.create({x:1700-dx,y:980-dy,scale});
                model.setBounds(3400,1950);
                let returning=false, settled=false, seated=false;
                for(let i=-hz;i<2.2*hz;i++) {
                    const u=Math.min(0,i/hz), ms=1000*(1+i/hz);
                    model.pointerMove(1700+dx*u,980+dy*u,ms);
                    const {state,x,y}=model.update(1/hz,ms);
                    if(i<.48*hz) continue;
                    const label=key+' at '+angle+'°, '+hz+' Hz';
                    if (state==='walk') {
                        assert.ok(!settled,label+' restarted');
                        returning=true;
                    } else {
                        assert.ok(state==='idle'||state==='sit',label+' '+state);
                        if (returning || state==='sit') settled=true;
                    }
                    if(state==='sit') {
                        seated=true;
                        assert.ok(x>1700 && y<980,label+' sat on wrong side');
                    }
                }
                assert.ok(seated,key+' did not finish turning at '+angle+'°');
            }
        }
    }
});

test('a curl rests outside the hip when a dog sits or waits',()=>{
    for(const key of ['pug','spitz']) for(const action of ['sit','loading']) {
        for(let i=0;i<=60;i++) {
            const p=petPose(key,action,i/60);
            const tail=world.CatRig.solve(p).tail;
            if(key==='spitz') {
                const tip=tail.at(-1);
                assert.ok(tip.x>24 && tip.y<28,action+' plume disappeared or stood up at '+i);
            } else {
                assert.ok(p.tail.curlUp>3 && tail.some(j=>j.z< -25),action+' lost curl at '+i);
            }
        }
    }
});

test('the tail carries into a happy turn smoothly and the last step finishes on target',()=>{
    const rig=world.CatRig;
    for(const key of allPets) for(const hz of [30,60,120]) for(const sign of [-1,1]) {
        petPose(key,'idle',0);
        const model=world.CatController.create({x:1100,y:700,scale:.95*rig.ANIMALS[rig.animal].scale});
        model.setBounds(2200,1400);
        let last, start, landed;
        for(let i=0;i<3.6*hz;i++) {
            const t=i/hz, x=1100+sign*20*Math.sin(Math.min(t,.8)*Math.PI*5);
            model.pointerMove(x,700,t*1000);
            const frame=model.update(1/hz,t*1000);
            if (frame.state==='purr360') start??=t;
            else if (start!==undefined) {
                landed??=t;
                assert.equal(frame.state,'idle',key+' took another step at '+hz+' Hz');
                assert.ok(frame.away<1,key+' missed the pointer at '+hz+' Hz');
            }
            if (start!==undefined && t-start>.17 && t-start<2.5) continue;
            const tip=rig.solve(frame.pose).tail.at(-1);
            if (landed!==undefined) {
                // The retriever immediately resumes the full standing wag.
                // Bound the handoff separately from the subsequent swings.
                const wag=['dog','dachshund','golden','jackRussell','borderCollie','fox','panda','wolf'].includes(key);
                const limit=wag && t>landed ? 4.2 : 2;
                assert.ok(distance3D(tip,last)*hz<limit*60,key+' tail switched sides after landing at '+hz+' Hz');
            } else if (last && start!==undefined && t-start<=.17) {
                assert.ok(distance3D(tip,last)*hz<10*60,key+' tail jumped on take-off at '+hz+' Hz');
            }
            last=tip;
        }
        assert.ok(landed-start>2.5,key+' did not finish turning at '+hz+' Hz');
    }
});

test('a gentle shake keeps each tail at its own height regardless of viewing angle',()=>{
    // Measure the solved bones, after model-specific carriage, blends and
    // contact with the floor. Bird fans and shell limbs have separate rigs.
    const rig=world.CatRig;
    // The Playground keeps the retriever low, the pug coiled and
    // the rabbit tucked throughout the turn. Heights are tip minus root.
    const limits={
        black:[45,52],orange:[45,52],scottishFold:[37,43],japaneseBobtail:[13,15],
        britishShorthair:[38,44],munchkin:[41,47],ragdoll:[46,53],bengal:[45,55],
        sphynx:[46,53],persian:[43,50],dog:[29,34],pug:[.6,.8],dachshund:[33,40],
        golden:[6,7],jackRussell:[26,31],borderCollie:[12,13],spitz:[16,29],
        rabbit:[-9,-8],hamster:[8,9],axolotl:[5,15],fox:[15,16],panda:[13,14],
        possum:[51,59],otter:[4,13],wolf:[12,13],lion:[47,54],tiger:[45,52],giantPanda:[10,11],
    };
    for(const [key,[low,high]] of Object.entries(limits)) {
        petPose(key,'idle',0);
        const height=tail=>tail.at(-1).y-tail[0].y;
        const model=world.CatController.create({x:400,y:400,scale:.95});
        model.setBounds(1200,800);
        let count=0;
        for(let i=0;i<240;i++) {
            const x=400+20*Math.sin(Math.min(i,48)*Math.PI/12);
            model.pointerMove(x,400,i*1000/60);
            const {state,pose:p}=model.update(1/60,i*1000/60);
            if(state!=='purr360' || p.fx.purr<.99) continue;
            const tail=rig.solve(p).tail;
            const rise=height(tail);
            assert.ok(rise>low && rise<high,key+' tail height '+rise+' at '+i);
            if (key==='pug' || key==='spitz') assert.ok(p.tail.curlUp>2.9,key+' lost its coil');
            const turned=rig.solve({...p,root:{...p.root,yaw:p.root.yaw+Math.PI}}).tail;
            assert.ok(Math.abs(height(turned)-rise)<.001,key+' tail follows camera at '+i);
            count++;
        }
        assert.ok(count>100,key+' incomplete happy turn');
    }
});

test('each animal retains a recognisable gesture when given time to rest',()=>{
    // Standing and sitting share a quiet opening beat. The longer previews
    // have room for one unhurried gesture, including its approach and release.
    const gestures={
        black:p=>p.legFR.y>31 && p.head.pitch>.2 && p.eyes.open<.5,
        orange:p=>p.legFL.y>15 && p.legFR.y>15 && p.mouth.open>.16,
        scottishFold:p=>p.legFL.y>3 && p.legFR.y<1,
        japaneseBobtail:p=>p.legFR.y>26 && p.legFR.x< -16 && p.legFL.y<1,
        britishShorthair:p=>p.eyes.open<.05 && p.legFL.x>=12,
        munchkin:p=>p.legFL.y>11 && p.legFR.y>11 && p.legFL.x-p.legFR.x<16,
        ragdoll:p=>p.head.roll>.12 && p.legFR.z>21,
        bengal:p=>p.eyes.lookX>.33 && p.head.z>24,
        sphynx:p=>p.earL.splay>.135 && p.earR.pitch<-.113,
        persian:p=>p.eyes.open<.1 && p.head.y<52,
        dog:p=>p.head.y<51.5 && p.pelvis.y>28.7 && p.legFL.z>18,
        pug:p=>p.head.roll>.12 && p.legFL.x>=12,
        dachshund:p=>p.head.y<51.6 && p.head.z>24 && p.head.pitch>.06,
        golden:p=>p.legFR.x< -16 && p.legFR.y>19 && p.mouth.open>.24,
        jackRussell:p=>p.earL.pitch<-.17 && p.head.yaw>.04,
        borderCollie:p=>p.earL.pitch<-.13 && p.head.roll>.115,
        spitz:p=>p.legFL.y>13 && p.legFR.y>13 && p.tail.curlSide>2.5,
        hamster:p=>p.legFR.y>25 && p.legFL.y>23 && p.eyes.open<.28,
        rabbit:p=>p.earR.pitch>.22 && p.legFL.y>19 && p.eyes.open<.3,
        burgerHamster:p=>p.legFL.y>19 && p.legFR.y>19 && p.head.pitch>.095,
        axolotl:p=>p.earL.splay>.18 && p.earR.splay>.18 && p.tail.wave>.18,
        frog:p=>p.head.pitch<-.13 && p.chest.y>31,
        duck:p=>p.head.yaw>.63 && p.head.pitch>.35 && p.legFL.y>28,
        hermitCrab:p=>p.head.z<10 && p.legFL.x<22,
        spider:p=>p.legFL.y>6 && p.legFR.y<1 && p.head.yaw>.11,
        crab:p=>p.legFR.y>8 && p.legFL.y<1 && p.earR.splay<-.1,
        fox:p=>p.head.roll>.11 && p.earR.pitch<-.09,
        panda:p=>p.legFL.y>13 && p.legFR.y>13 && p.legFL.x-p.legFR.x<19,
        penguin:p=>p.legFL.y>29 && p.legFR.y<12,
        possum:p=>p.head.yaw<-.12 && p.head.roll>.061,
        otter:p=>p.legFL.y>26 && p.legFR.y>26 && p.eyes.happy>.84,
        capybara:p=>p.eyes.open<.05 && p.head.roll<-.061,
        giantPanda:p=>p.legFL.y>24 && p.eyes.happy>.45 && p.mouth.open>.12,
        wolf:p=>p.head.yaw<-.151 && p.earR.pitch<-.134,
        lion:p=>p.head.pitch<-.26 && p.mouth.open>.67 && p.eyes.open<.25,
        tiger:p=>p.legFL.y>25 && p.eyes.open<.26 && p.mouth.open>.13,
    };
    assert.deepEqual(Object.keys(gestures).sort(),[...allPets].sort());
    for(const [key,gesture] of Object.entries(gestures)) {
        let longest=0;
        for(const name of ['idle','sit']) {
            let span=0;
            for(let i=0;i<120;i++) {
                span=gesture(petPose(key,name,i/120)) ? span+1 : 0;
                longest=Math.max(span,longest);
            }
        }
        assert.ok(longest>=5,key+' gesture missing or too brief');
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
    for (const key of ['black','orange','dog','pug','dachshund','golden','fox','panda',
        'lion','munchkin','borderCollie','giantPanda']) {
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

test('only a running penguin lies on its belly with both webs pointing backwards',()=>{
    // Inspect the axes used to build the skin, after retargeting and blending.
    for(const key of ['penguin','duck']) {
        const spec=world.CatRig.ANIMALS[key], form=spec.form;
        let model;
        spec.form=(m,...args)=>{ model=m; return form(m,...args); };
        try {
            for(const action of ['walk','run']) for(let i=0;i<12;i++) {
                model=null;
                world.samplePet(key,action,i/12,0,false,'',1,1,0);
                const {belly,flippers,head}=model, axis=belly.axes[1];
                const sliding=key==='penguin' && action==='run';
                const label=key+' '+action+' '+i;
                if(sliding) assert.ok(axis.z>.98 && head.y<35 && head.z>32,label);
                else assert.ok(axis.y>.98 && head.y>40,label);
                for(const side of [-1,1]) {
                    const foot=flippers[side];
                    assert.ok(sliding ? foot.fore<-.85 : foot.fore>.85,label);
                }
            }
        } finally {
            spec.form=form;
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
    const duck=pose('duck','idle',.653);
    assert.ok(duck.head.pitch>.4 && duck.legFL.y>duck.legFR.y+10);
    const penguin=pose('penguin','sit',.57);
    assert.ok(penguin.legFL.y>penguin.legFR.y+20);
    const frog=pose('frog','run',.095);
    assert.ok(frog.root.y===0 && frog.root.squash<pose('frog','run',0).root.squash);
    const crab=pose('hermitCrab','sit',.663);
    assert.ok(crab.legFL.x<22 && crab.legFR.x> -22);
    const hamster=pose('burgerHamster','idle',.61);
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

test('the eight Playground pets retain their original tail channels in every sprite frame',()=>{
    // Isolate the built-in rig so a desktop gesture cannot change both
    // expected and actual poses. These are the original 446 frames per pet.
    const reference=vm.createContext({});
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../macOS/animals.js'),'utf8'),reference);
    const {CatRig:rig,CatClips:lib}=reference;
    for(const key of ['black','orange','dog','pug','dachshund','golden','hamster','rabbit']) {
        rig.coat=key;
        lib.animal=rig.animal;
        const channels=['side','lift','curlUp','curlSide','ground'];
        // These two rigs use wave and phase for cheeks, nose and ears only.
        if(key!=='hamster' && key!=='rabbit') channels.push('wave','phase');
        for(const [name,clip] of Object.entries(lib.clips)) {
            for(let i=0;i<clip.frames;i++) {
                const t=i/(clip.frames-(clip.loop?0:1));
                const target=clip.pose(t,-Math.PI/4).tail;
                const actual=petPose(key,name,t).tail;
                for(const k of channels)
                    assert.ok(Math.abs(actual[k]-target[k])<1e-8,key+' '+name+' frame '+i+' '+k);
            }
        }
    }
});

test('standing and sitting tail angles match the Playground at quarter phase',()=>{
    // Measured in milliradians at frame 9/32. In the front view a standing
    // cat's tail rises between the ears. It lies alongside the hip when seated.
    const anchors={
        black:[[873,244,1093,334],[0,2420,0,-1874]],
        dog:[[873,663,1093,970],[0,2234,0,-1194]],
        golden:[[84,663,328,679],[-160,2234,0,-836]],
        pug:[[50,340,5500,360],[0,0,4400,366]],
    };
    for(const [key,poses] of Object.entries(anchors)) {
        for(const [i,name] of ['idle','sit'].entries()) {
            const q=petPose(key,name,.25).tail;
            assert.deepEqual([q.lift,q.side,q.curlUp,q.curlSide].map(v=>Math.round(v*1000)),poses[i],key+' '+name);
        }
    }
    for(const key of ['scottishFold','britishShorthair','munchkin','bengal','sphynx','persian',
                       'ragdoll','tiger','lion','possum','japaneseBobtail']) {
        for(const action of ['idle','walk','run','sit','sleep','wake','purr360']) for(let i=0;i<24;i++) {
            const cat=petPose('black',action,i/24).tail;
            const other=petPose(key,action,i/24).tail;
            for(const k of ['side','lift','curlSide','curlUp'])
                assert.equal(other[k],cat[k],key+' '+action+' '+k);
        }
    }
});

test('red panda rings narrow and pass behind the tip as the tail turns toward us',()=>{
    const appearance=vm.runInContext('appearance',world);
    const ctx=vm.runInContext('new Paths()',world);
    let bands, left, right;
    ctx.moveTo=x=>{left=x;};
    ctx.lineTo=x=>{right=x;};
    ctx.fill=function(){
        if(this.fillStyle==='#F4B87D') bands.push({width:right-left,alpha:this.globalAlpha});
    };
    function paint(yaw) {
        bands=[];
        const p=petPose('panda','purr360',0);
        p.root.yaw+=yaw;
        appearance.configure('panda',false,'');
        ctx.start(0,0);
        appearance.draw(ctx,p,{state:'purr360',scale:1});
        return bands;
    }
    const profile=paint(-Math.PI/4), back=paint(-165*Math.PI/180);
    assert.equal(profile.length,4);
    assert.ok(profile.every(b=>b.width>4 && b.alpha>.95));
    assert.ok(back.length>=2 && back[0].width<profile[0].width*.6);
    assert.ok(back[0].alpha<.75 && back.at(-1).alpha>.95);
    appearance.configure('panda',true,'');
});

test('the loading indicator sits on the forehead and turns away with the face',()=>{
    const appearance=vm.runInContext('appearance',world);
    const ctx=vm.runInContext('new Paths()',world);
    let path, spokes;
    // Each spoke is a capsule projected on the skull. Measure the
    // actual vertices, so a screen-space ring above the ears fails.
    ctx.beginPath=()=>{ path=[]; };
    ctx.moveTo=ctx.lineTo=(x,y)=>path.push({x,y});
    ctx.fill=function(){
        if(path.length===14 && this.fillStyle.startsWith('rgba(')) spokes.push(path);
    };
    for(const key of ['britishShorthair','black','orange','japaneseBobtail','dog','golden']) {
        appearance.configure(key,true,'');
        for(const yaw of [0,-Math.PI/5,Math.PI/5,Math.PI]) {
            const p=petPose(key,'loading',2.28/3.2);
            p.root.yaw+=yaw;
            const resolved=appearance.resolve(p,'loading');
            const head=world.CatRig.project(resolved.model.head);
            ctx.start(0,0);
            spokes=[];
            appearance.draw(ctx,p,{state:'loading',resolved,scale:1});
            // Tilt can hide the rim on the far side of a rounded skull.
            if(yaw===Math.PI) assert.equal(spokes.length,0,key);
            else if(!yaw || key==='britishShorthair') assert.equal(spokes.length,8,key+' '+yaw);
            else assert.ok(spokes.length>0 && spokes.length<=8,key+' '+yaw);
            for(const points of spokes) for(const {x,y} of points) {
                assert.ok(y<head.y && Math.hypot(x-head.x,y-head.y)<24,key+' '+yaw);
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
