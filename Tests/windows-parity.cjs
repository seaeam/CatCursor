// Run after Windows/native/pack.cjs. Compare the build's actual JSRT payload
// with the untransformed files that JavaScriptCore loads on macOS.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const mac = vm.createContext({});
for (const file of ['macOS/animals.js', 'Resources/yarn.js', 'macOS/Geometry.js', 'macOS/Appearance.js'])
    vm.runInContext(read(file), mac, {filename: file});
const win = vm.createContext({});
vm.runInContext(read('dist/native/motion.js'), win);
const configure = vm.runInContext('appearance.configure', mac);
const pets = [...read('macOS/Volume.swift').matchAll(/Pet\("(\w+)"/g)].map(match => match[1]);

function same(a, b, label) {
    assert.equal(a[0], b[0], label + ' command length');
    for (let i=1; i<a[0]; i++) {
        if (a[i] !== b[i]) assert.equal(a[i], b[i], label+' at '+i);
    }
}

test('all pets and actions emit identical drawing commands at equal sampling density', () => {
    assert.equal(pets.length, 12);
    const clips = Object.keys(mac.CatClips.clips);
    assert.equal(clips.length, 16);
    for (const pet of pets) for (const clip of clips) {
        for (const [phase,lit,color,ratio] of [[.24,false,'',2],[.73,true,'',3],[.48,true,'#A36341',2]]) {
            const args = [pet, clip, phase, .2, lit, color];
            const eyes = [-.32,.54,-.25,.38,true];
            same(mac.samplePet(...args,ratio,.91,-Math.PI/4,false,...eyes),
                win.dispatch(5,...args,.91,...eyes,ratio), pet+' '+clip+' '+phase);
        }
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
