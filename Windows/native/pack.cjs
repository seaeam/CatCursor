// Feed the exact same rig, controller, path encoder and coat logic to JSRT.
const fs = require('node:fs');
const path = require('node:path');
const {transformSync} = require('esbuild');
const out = path.resolve(process.argv[2] || path.join(__dirname,'../../dist/native'));
fs.mkdirSync(out,{recursive:true});
// A Windows checkout uses CRLF. Keep the last Swift enum case and the JS payload identical on both hosts.
const read = f => fs.readFileSync(path.join(__dirname,f),'utf8').replace(/\r\n/g,'\n');
const write = (file, data) => fs.writeFileSync(path.join(out,file),data);
require('../../macOS/animals.js');
const preferences = read('../../macOS/Preferences.swift');
const clips = [...preferences.matchAll(/\("(\w+)", "([^"]+)"\)/g)]
  .filter(m=>CatClips.clips[m[1]]);
// Share the exact labels, order and #RRGGBB values with the Swift drawer.
const palettes = [...preferences.matchAll(/static let (\w+) = \[\s*(FurOption\([\s\S]*?)\s*\]/g)]
    .map(([,key,text])=>{
        const rows = [...text.matchAll(/FurOption\("([^"]+)", "([^"]+)", "(#[\da-fA-F]{6}|)"\)/g)];
        if (rows.length!==6 || rows.filter(m=>!m[3]).length!==1) throw Error('Bad palette: '+key);
        return 'constexpr FurOption '+key+'Fur[] = {\n'+rows.map(([,zh,en,hex])=>
            '    {L"'+zh+'", L"'+en+'", L"'+hex+'"}').join(',\n')+'\n};';
    });
const catalog = read('../../macOS/Volume.swift');
const families = preferences.match(/enum Family[^{]+\{\s*case ([^\n]+)/)[1].split(', ');
const titles = new Map([...preferences.matchAll(/case \.(\w+): return l\("([^"]+)", "([^"]+)"\)/g)]
  .map(([,key,zh,en])=>[key, [zh,en]]));
const pets = [...catalog.matchAll(/Pet\(\s*"(\w+)",\s*"([^"]+)",\s*"([^"]+)",\s*\.(\w+),\s*"#([\da-f]{6})",\s*(\d+),\s*"(\w+)",\s*(\d+),\s*"(\w+)",\s*"(\w+)"\s*\)/gi)];
if (new Set(clips.map(v=>v[1])).size!==16 || !pets.length || families.some(k=>!titles.has(k)) ||
    new Set(pets.map(v=>v[1])).size!==catalog.match(/\bPet\(/g).length ||
    pets.some(row=>!families.includes(row[4]))) throw Error('Unexpected macOS catalog');
const sources = require('../../scripts/pet-sources.cjs').map(file=>'../../'+file);
const script = [...sources,'kernels.js','runtime.js'].map(read).join('\n;\n');
const code = transformSync(script,{target:'es2015',charset:'ascii',format:'iife',legalComments:'none'}).code;
write('motion.js','this.globalThis=this;\n'+read('compat.js')+'\n'+code);
write('catalog.h',`#pragma once
struct FurOption { const wchar_t *zh, *en, *hex; };
${palettes.join('\n')}
struct Family { const wchar_t *zh,*en; };
constexpr Family families[]={
${families.map(key=>`    {L"${titles.get(key)[0]}",L"${titles.get(key)[1]}"}`).join(',\n')}
};
struct Animal {
    const wchar_t *key,*zh,*en;
    int family,ink,avatarY;
    const wchar_t *up;
    int sounds;
    const wchar_t *down,*happy;
};
constexpr Animal animals[]={
${pets.map(([,key,zh,en,family,ink,avatar,up,count,down,happy])=>
    `{L"${key}",L"${zh}",L"${en}",${families.indexOf(family)},0x${ink},${avatar},L"${up}",${count},L"${down}",L"${happy}"}`).join(',\n')}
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
