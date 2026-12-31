// Run after Windows/native/pack.cjs. Compare the build's actual JSRT payload
// with the untransformed files that JavaScriptCore loads on macOS.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const mac = vm.createContext({});
for (const file of require('../scripts/pet-sources.cjs'))
    vm.runInContext(read(file), mac, {filename: file});
const win = vm.createContext({});
vm.runInContext(read('dist/native/motion.js'), win);
const configure = vm.runInContext('appearance.configure', mac);
const pets = [...read('macOS/Volume.swift').matchAll(/Pet\("(\w+)"/g)].map(match => match[1]);

const original = 'black orange dog pug dachshund golden spider hamster rabbit fox panda crab'.split(' ');
const additions = [
    'scottishFold japaneseBobtail britishShorthair munchkin ragdoll bengal sphynx persian',
    'jackRussell borderCollie spitz',
    '',
    'burgerHamster axolotl frog duck hermitCrab',
    'possum otter capybara penguin giantPanda wolf lion tiger',
].map(s => s ? s.split(' ') : []);

test('both native catalogs include the expanded families and all existing keys', () => {
    const expected = original.concat(...additions);
    assert.deepEqual(pets.slice(0, original.length), original, 'legacy colour slots');
    assert.deepEqual(pets.slice().sort(), expected.sort());
    const header = read('dist/native/catalog.h');
    const rows = [...header.matchAll(/\{L"(\w+)",L"([^"]+)",L"([^"]+)",(\d+),0x([\da-f]+),(\d+),L"(\w+)",(\d+),L"(\w+)",L"(\w+)"\}/gi)];
    assert.deepEqual(rows.map(r=>r[1]), pets);
    for (const [,key,zh,en,family,ink,avatar,up,count,down,happy] of rows) {
        assert.ok(/\p{Script=Han}/u.test(zh) && /^[A-Z]/.test(en),key);
        assert.ok(+avatar>0 && +avatar<75, key+' avatar');
        if (!original.includes(key)) assert.ok(additions[family].includes(key), key+' family');
        for (const sound of [happy,down+1,down+2,...Array.from({length:+count},(_,i)=>up+(i+1))])
            assert.ok(fs.existsSync(path.join(__dirname,'..','macOS/Sounds',sound+'.mp3')), key+' '+sound);
    }
});

test('new pets can be selected, tinted and imported even before drawing an existing pet', () => {
    for (const key of additions.flat()) {
        const json = JSON.stringify({coat:key,color:'#A487D1',shading:true,scale:1.16,opacity:.73});
        assert.equal(win.dispatch(6,json),key+' #A487D1 1 116 73',key);
        assert.equal(mac.CatRig.COATS[key]?.animal, key, key+' model');
    }
});

function same(a, b, label) {
    assert.equal(a[0], b[0], label + ' command length');
    for (let i=1; i<a[0]; i++) {
        if (a[i] !== b[i]) assert.equal(a[i], b[i], label+' at '+i);
    }
}

test('intermediate sizes and stripe colours survive presets and match both native previews',()=>{
    const preset={coat:'black',color:'#987253',shading:true,scale:.78,opacity:.85,stripes:'#633518'};
    assert.equal(win.dispatch(6,JSON.stringify(preset)),'black #987253 1 78 85 #633518');
    for(const bad of [{scale:.54},{scale:1.17},{stripes:'red'},{stripes:5}])
        assert.equal(win.dispatch(6,JSON.stringify({...preset,...bad})),'');
    for(const coat of ['black','orange','bengal','dog']) for(const phase of [.164,.7]) {
        const style=coat==='dog' ? '#2D2928' : '#987253|#633518';
        const args=[coat,'sit',phase,.2,true,style];
        same(mac.samplePet(...args,2),win.dispatch(5,...args,1,0,0,0,0,false,2),coat+' '+phase);
    }
});

test('all pets and actions emit identical drawing commands at equal sampling density', () => {
    assert.equal(pets.length, 36);
    const clips = Object.keys(mac.CatClips.clips);
    assert.equal(clips.length, 16);
    for (const pet of pets) for (const clip of clips) {
        const samples=[[.24,false,'',2],[.73,true,'',3],[.48,true,'#A36341',2]];
        if (clip==='spinFall') {
            // Last step, shoulder contact, roll-through and first push up.
            for (const t of [.435,.57,.59,.875]) samples.push([t,true,'',2]);
        }
        for (const [phase,lit,color,ratio] of samples) {
            const args = [pet, clip, phase, .2, lit, color];
            const eyes = [-.32,.54,-.25,.38,true];
            same(mac.samplePet(...args,ratio,.91,-Math.PI/4,false,...eyes),
                win.dispatch(5,...args,.91,...eyes,ratio), pet+' '+clip+' '+phase);
        }
    }
});

test('detailed settings previews keep their contours, gaze and a bounded idle loop on Windows', () => {
    for (const key of pets) for (const clip of ['sit','walk','meow']) {
        const gaze = clip === 'sit';
        const args = [key,clip,gaze ? .75 : .43,1,true,''];
        const eyes = [.7,-.28,.5,-.22,gaze];
        const frame = win.dispatch(5,...args,1,...eyes,4);
        same(mac.samplePet(...args,4,1,-Math.PI/4,false,...eyes),frame,key+' '+clip);
        if (gaze) assert.ok(frame[0]*8*120 <= 32*1024*1024,key+' exceeds the idle cache');
    }
});

test('desktop input, switches of monitor density, loading and yarn match', () => {
    for (const pet of pets) {
        mac.reset();configure(pet,true,'');win.dispatch(0,pet,true,'');
        for (let i=0;i<36;i++) {
            const t=i*1000/120,x=300+i*6,y=375+40*Math.cos(i*.3);
            mac.movePointer(x,y,t);win.dispatch(3,x,y,t);
            if(i===4){mac.scrollPointer(0,120,t);win.dispatch(4,0,120,t);}
            const action=i===2?'left':i>=8&&i<20?'drag':i===20?'drop':i===30?'up':'';
            const args=[t,1/120,x,y,1350,900,pet,.95,action];
            const ratio=i<15?1:2,busy=i>32;
            same(mac.updatePet(...args,0,0,ratio,busy),win.dispatch(1,...args,ratio,busy),pet+' desktop '+i);
            same(mac.ballFrame(),win.dispatch(2),pet+' ball '+i);
        }
    }
});

test('sleep, fast wake and first chase frames match the Windows payload',()=>{
    const state=vm.runInContext('() => displayed.state',mac);
    for (const pet of ['black','pug','duck','spider','panda','tiger']) {
        mac.reset(); configure(pet,false,''); win.dispatch(0,pet,false,'');
        let waking=0, chased=false;
        for(let i=-50;i<48;i++) {
            const dt=i<0 ? .1 : 1/30, x=i<0 ? 400 : 870;
            const args=[5000+i*dt*1000,dt,x,400,1440,900,pet,.95,''];
            const a=mac.updatePet(...args,0,0,1,false);
            same(a,win.dispatch(1,...args,1,false),pet+' wake frame '+i);
            if(i===-1) assert.equal(a[3],1);
            if(i>=0 && state()==='wake') waking++;
            if(i>=0 && state()==='run') chased=true;
        }
        assert.ok(waking>=18 && chased,pet);
    }
});

test('desktop return and hard-shake footfalls match the Windows payload',()=>{
    const state=vm.runInContext('() => displayed.state',mac);
    for (const pet of ['black','orange','penguin','crab','spider']) {
        mac.reset(); configure(pet,false,''); win.dispatch(0,pet,false,'');
        let steps=0;
        for(let i=-30;i<=150;i++) {
            const t=(i+30)*1000/30;
            const shake=i>60 ? 100*Math.sin(Math.min(24,i-60)*Math.PI/3) : 0;
            const x=1000+Math.min(0,i)*20+shake,y=600+Math.min(0,i)*7;
            const args=[t,1/30,x,y,1800,1200,pet,.95,''];
            const frame=win.dispatch(1,...args,1,false);
            same(mac.updatePet(...args,0,0,1,false),frame,pet+' frame '+i);
            if(i===12) assert.ok(frame[1]<x,pet+' skipped the pause');
            if(i===55) assert.ok(frame[1]>x && frame[2]<y,pet+' missed upper right');
            if(state()==='spinFall') steps++;
        }
        assert.ok(steps>50,pet+' did not turn and fall');
    }
});

test('full-screen exit, interrupted re-entry and screen edges match the native Windows payload',()=>{
    for (const key of pets) {
        mac.reset(); configure(key,true,''); win.dispatch(0,key,true,'');
        for (const [i,progress] of [0,.2,.67,.95,.5,.18,0].entries()) {
            const args=[i*30,.03,1,1,1440,900,key,1.16,''];
            same(mac.updatePet(...args,0,0,2,false,progress),
                win.dispatch(1,...args,2,false,progress),key+' exit '+i);
        }
    }
});
