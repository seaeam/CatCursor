// Only these standalone, platform-specific files go into a release.
const fs = require('node:fs');
const path = require('node:path');
const assets = [
    'CatCursor-macOS-Apple-Silicon-arm64.dmg',
    'CatCursor-macOS-Intel-x86_64.dmg',
    'CatCursor-Windows-x64.exe',
    'CatCursor-Windows-x86.exe',
    'CatCursor-Windows-arm64.exe',
];

function verify(name, buffer) {
    if (!assets.includes(name)) throw Error('Unexpected file: '+name);
    if (name.endsWith('.dmg')) {
        // The producing Mac also mounts both images, checks the code
        // signatures and requires a single, matching Mach-O architecture.
        if (buffer.length<512 || buffer.toString('ascii',buffer.length-512,buffer.length-508)!=='koly')
            throw Error('Missing DMG trailer: '+name);
        return;
    }
    const arch = name.split('-').pop().split('.')[0];
    const offset = buffer.readUInt32LE(0x3c);
    if (buffer.readUInt16LE(0)!==0x5a4d || buffer.readUInt32LE(offset)!==0x4550 ||
        buffer.readUInt16LE(offset+4)!=={x64:0x8664,x86:0x14c,arm64:0xaa64}[arch])
        throw Error('Wrong Windows architecture: '+name);
}
if (require.main === module) {
    for (const name of assets) verify(name,fs.readFileSync(path.join(__dirname,'..','dist',name)));
    console.log(assets.join('\n'));
}
module.exports = {assets, verify};
