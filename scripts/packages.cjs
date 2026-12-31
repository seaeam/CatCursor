// Only these standalone, platform-specific files go into a release.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const assets = [
    'CatCursor-macOS-Apple-Silicon-arm64.dmg',
    'CatCursor-macOS-Intel-x86_64.dmg',
    'CatCursor-Windows-x64.exe',
    'CatCursor-Windows-x86.exe',
    'CatCursor-Windows-arm64.exe',
];

function verify(name, buffer, version) {
    if (!assets.includes(name)) throw Error('Unexpected file: '+name);
    if (name.endsWith('.dmg')) {
        // The local macOS hook mounts both images. Here only check the
        // container trailer before publishing the release assets.
        if (buffer.length<512 || buffer.toString('ascii',buffer.length-512,buffer.length-508)!=='koly')
            throw Error('Missing DMG trailer: '+name);
        return;
    }
    const arch = name.split('-').pop().split('.')[0];
    const offset = buffer.readUInt32LE(0x3c);
    if (buffer.readUInt16LE(0)!==0x5a4d || buffer.readUInt32LE(offset)!==0x4550 ||
        buffer.readUInt16LE(offset+4)!=={x64:0x8664,x86:0x14c,arm64:0xaa64}[arch])
        throw Error('Wrong Windows architecture: '+name);
    if (version) {
        // VS_FIXEDFILEINFO in the VERSIONINFO resource emitted by windres.
        const start = buffer.indexOf(Buffer.from('bd04effe00000100','hex'));
        const [major,minor,patch] = version.split('.').map(Number);
        if (start<0 || buffer.readUInt32LE(start+16)!==major*65536+minor ||
            buffer.readUInt32LE(start+20)!==patch*65536)
            throw Error('Wrong Windows product version: '+name);
    }
}
if (require.main === module) {
    const dir = process.argv[2] || path.join(__dirname,'..','dist');
    const version = fs.readFileSync(path.join(__dirname,'..','VERSION'),'utf8').trim();
    const manifest = assets.map(name => {
        const bytes = fs.readFileSync(path.join(dir,name));
        verify(name,bytes,version);
        return createHash('sha256').update(bytes).digest('hex')+'  '+name+'\n';
    }).join('');
    // Check the whole list so even a missing line aborts publication.
    if (process.argv[3]==='--verify' && fs.readFileSync(path.join(dir,'SHA256SUMS'),'utf8')!==manifest)
        throw Error('Local package checksums do not match');
    console.log(assets.join('\n'));
}
module.exports = {assets, verify};
