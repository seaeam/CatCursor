/* Bake the same rig used by macOS. The Windows executable needs only the
   cropped PNG frames and their offsets, never Node or a browser. */
const {createCanvas} = require('@napi-rs/canvas');
const fs = require('node:fs');
const path = require('node:path');
require('../../macOS/animals.js');
const yarn = Function(fs.readFileSync(path.join(__dirname,'../../Resources/yarn.js'),'utf8')+';return createYarn()')();
const out = process.argv[2];
fs.mkdirSync(out,{recursive:true});
const table = [], frames = [], header = [];
const scale=2, origin=300, tau=2*Math.PI;
const canvas = createCanvas(600,600), ctx=canvas.getContext('2d');
const small = createCanvas(1,1);
function capture(draw) {
    ctx.resetTransform();
    ctx.clearRect(0,0,600,600);
    ctx.save();
    ctx.translate(origin,origin);
    ctx.scale(scale,scale);
    draw(ctx);
    ctx.restore();
    const pixels=canvas.data();
    let x0=600,y0=600,x1=0,y1=0;
    for(let i=3;i<pixels.length;i+=4) {
        if(!pixels[i])continue;
        const x=(i>>2)%600,y=Math.floor(i/2400);
        x0=Math.min(x,x0);x1=Math.max(x,x1);
        y0=Math.min(y,y0);y1=Math.max(y,y1);
    }
    if(x0<=0||y0<=0||x1>=599||y1>=599||x0>x1)throw Error('clipped or blank frame');
    const w=x1-x0+1,h=y1-y0+1;
    small.width=w;small.height=h;
    small.getContext('2d').drawImage(canvas,x0,y0,w,h,0,0,w,h);
    const png=small.toBuffer('image/png');
    table.push([x0-origin,y0-origin,w,h,0,png.length]);
    frames.push(png);
}
function clip(name,dirs,count,duration,draw) {
    header.push('constexpr Clip '+name+'{'+[frames.length,dirs,count,duration].join(',')+'};');
    for(let d=0;d<dirs;d++)for(let f=0;f<count;f++)draw(tau*d/dirs,f,count);
}
const directions = {walk:16,run:16,idle:16,stretch:16,pawLeft:8,pawRight:8,pawBoth:8};
const controller = CatController.create();
header.push('constexpr double sitAt='+controller._.facts.sitAt+';');
// The atlas uses discrete poses. For each change of gait, enter on the frame
// whose four paws are closest to their current height and fore/aft position.
function entryFrames(from,to) {
    const a=CatClips.clips[from], b=CatClips.clips[to];
    return Array.from({length:a.frames},(_,i)=>{
        const p=a.pose(i/a.frames);
        let best=0, error=Infinity;
        for(let j=0;j<b.frames;j++) {
            const q=b.pose(j/b.frames);
            let d=0;
            for(const leg of ['legFL','legFR','legBL','legBR'])
                d+=(p[leg].z-q[leg].z)**2+2*(p[leg].y-q[leg].y)**2;
            if(d<error){best=j;error=d;}
        }
        return best;
    });
}
const {facts}=controller._, tune=CatController.TUNE;
header.push('namespace motion {');
for(const [key,value] of Object.entries({
    projection:Math.sin(CatRig.ELEVATION),reach:facts.reach,
    turn:tune.turn,turnMax:tune.turnMax,tow:tune.tow,
    leadSlow:tune.lead[0],leadFast:tune.lead[1],
    walkOn:tune.walkOn,walkOff:tune.walkOff,runOn:tune.runOn,runOff:tune.runOff,
    walkRate:tune.walkRate,runRate:tune.runRate,
    walkStride:facts.gait.walk.stride,runStride:facts.gait.run.stride,
    sitAfter:tune.sitAfter,sleepAfter:tune.sleepAfter,faceAfter:tune.faceAfter,
    wakePx:tune.wakePx,runWakePx:tune.runWakePx,fastWake:tune.fastWake
}))header.push(`constexpr double ${key}=${value};`);
for(const from of ['idle','walk','run']) for(const to of ['walk','run']) {
    if(from===to)continue;
    header.push(`constexpr int ${from}To${to==='run'?'Run':'Walk'}[]={${entryFrames(from,to)}};`);
}
header.push('}');
for(const coat of ['black','orange']) {
    if(coat==='orange')header.push('constexpr int coatOffset = '+frames.length+';');
    CatRig.coat=coat;
    for(const [key,c] of Object.entries(CatClips.clips)) {
        const dirs=directions[key] || 1;
        clip(coat+'_'+key,dirs,c.frames,c.duration,(angle,f,n)=>{
            const yaw=dirs===1? -Math.PI/4 : angle;
            const t=f/(c.loop?n:n-1);
            const pose=key==='stretch'?CatClips.stretchAt(t,24):c.pose(t,yaw);
            pose.root.yaw+=yaw;
            if(key==='sleep'||key==='purr360'||key==='meow')pose.fx.phase=t;
            capture(g=>CatRig.draw(g,pose,{coat}));
        });
    }
    const voice = CatClips.clips.meow;
    clip(coat+'_softMeow',1,voice.frames,voice.duration,(_,f,n)=>{
        const t=f/(n-1);
        const pose=CatClips.clips.idle.pose(t);
        CatClips.scream(pose,CatClips.meowAt(t),0,t*voice.duration);
        pose.root.yaw-=Math.PI/4;
        capture(g=>CatRig.draw(g,pose,{coat}));
    });
}
yarn.bounds(-500,1000,-500,500,1,true);
const b=yarn.b;
b.x=b.z=0;
clip('ball',1,32,0,(_,f,n)=>{
    yarn.carry(b.x+tau*b.r/n,0,1/60);
    b.x=0;
    b.tail.forEach((p,i)=>{p.x=i*3.4;p.z=7*Math.sin(i*.62+tau*f/n)});
    capture(g=>yarn.draw(g));
});
let offset=table.length*24;
const bytes=Buffer.alloc(offset);
table.forEach((row,i)=>{
    row[4]=offset;offset+=row[5];
    row.forEach((v,j)=>bytes.writeInt32LE(v,i*24+j*4));
});
fs.writeFileSync(path.join(out,'frames.bin'),Buffer.concat([bytes,...frames]));
fs.writeFileSync(path.join(out,'clips.h'),header.join('\n'));
console.log(frames.length,'frames,',offset,'bytes');
