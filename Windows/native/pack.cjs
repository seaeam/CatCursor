// Feed the exact same rig, controller, path encoder and coat logic to JSRT.
const fs = require('node:fs');
const path = require('node:path');
const {transformSync} = require('esbuild');
const out = path.resolve(process.argv[2] || path.join(__dirname,'../../dist/native'));
fs.mkdirSync(out,{recursive:true});
const read = f => fs.readFileSync(path.join(__dirname,f),'utf8');
const write = (file, data) => fs.writeFileSync(path.join(out,file),data);
require('../../macOS/animals.js');
const clips = [...read('../../macOS/Preferences.swift').matchAll(/\("(\w+)", "([^"]+)"\)/g)]
  .filter(m=>CatClips.clips[m[1]]);
const pets = [...read('../../macOS/Volume.swift').matchAll(/Pet\("(\w+)", "([^"]+)", "(\w+)", (\d+), "(\w+)", "(\w+)"\)/g)];
if (new Set(clips.map(v=>v[1])).size!==16 || pets.length!==12) throw Error('Unexpected macOS catalog');
const script = ['../../macOS/animals.js','../../Resources/yarn.js','../../macOS/Geometry.js',
  '../../macOS/Appearance.js','runtime.js'].map(read).join('\n;\n');
const code = transformSync(script,{target:'es2015',charset:'ascii',format:'iife',legalComments:'none'}).code;
write('motion.js','this.globalThis=this;\n'+read('compat.js')+'\n'+code);
write('catalog.h',`#pragma once
struct Animal {const wchar_t *key,*zh,*up;int sounds;const wchar_t *down,*happy;};
constexpr Animal animals[]={
${pets.map(([,key,zh,up,count,down,happy])=>`{L"${key}",L"${zh}",L"${up}",${count},L"${down}",L"${happy}"}`).join(',\n')}
};
struct Action {const wchar_t *key,*zh;double duration;int frames;bool loop;};
constexpr Action clips[]={
${clips.map(([,key,zh])=>{
    const c=CatClips.clips[key];
    return `{L"${key}",L"${zh}",${c.duration},${c.frames},${!!c.loop}}`;
}).join(',\n')}
};\n`);

// Decode the existing short sound effects once, at build time. No codec or
// temporary audio files on the user's machine.
async function sounds(){
  const {MPEGDecoder} = await import('mpg123-decoder');
  const dir=path.join(__dirname,'../../macOS/Sounds'), chunks=[], names=[];
  let offset=0;
  for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.mp3')).sort()){
    const decoder=new MPEGDecoder();
    await decoder.ready;
    const {channelData,sampleRate,samplesDecoded}=decoder.decode(fs.readFileSync(path.join(dir,file)));
    if(!samplesDecoded) throw Error('No audio: '+file);
    const buf=Buffer.alloc(samplesDecoded*2);
    for(let i=0;i<samplesDecoded;i++){
      let sum=0;
      for(const channel of channelData)sum+=channel[i];
      buf.writeInt16LE(Math.round(32767*Math.min(1,Math.max(-1,sum/channelData.length))),2*i);
    }
    names.push(`{L"${path.parse(file).name}",${sampleRate},${offset},${samplesDecoded}}`);
    chunks.push(buf); offset+=buf.length;
    decoder.free();
  }
  write('sounds.bin',Buffer.concat(chunks));
  write('sounds.h','constexpr struct Sample { const wchar_t *name;int rate,offset,length; } samples[]={\n'+names.join(',\n')+'};\n');
  console.log(pets.length,'pets,',clips.length,'actions,',names.length,'sounds');
}
sounds().catch(e=>{console.error(e);process.exitCode=1;});
