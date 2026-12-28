// Regenerate the checked-in artwork with the same renderer used by the Windows build.
const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const native = createRequire(path.join(__dirname, '../Windows/native/package.json'));
const {createCanvas} = native('@napi-rs/canvas');
require('../macOS/animals.js');

function sleepingCat({iconOnly}) {
    const canvas = iconOnly ? createCanvas(1024, 1024) : createCanvas(1694, 978);
    const ctx = canvas.getContext('2d');
    if (!iconOnly) {
        ctx.fillStyle = '#EAEAEA';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#E9B53A';
        ctx.beginPath();
        ctx.ellipse(889, 625, 743.5, 278.5, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Center the cat itself in the icon. Only the README shows the full scene.
    const yaw = -Math.PI / 4;
    const pose = CatClips.clips.sleep.pose(0.089, yaw);
    pose.root.yaw += yaw;
    const framing = iconOnly ? {x: 529, y: 743, scale: 13.2} : {x: 889, y: 625.25, scale: 8.45};
    CatRig.draw(ctx, pose, {...framing, coat: 'black', shadow: !iconOnly, fx: !iconOnly});
    return canvas;
}

// Windows accepts a PNG payload per resolution in an ICO directory.
function windowsIcon(icon) {
    const sizes = [16, 24, 32, 48, 64, 128, 256];
    const header = Buffer.alloc(6 + 16 * sizes.length);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(sizes.length, 4);
    let offset = header.length;
    const frames = sizes.map((size, index) => {
        const canvas = createCanvas(size, size);
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(icon, 0, 0, size, size);
        const data = canvas.toBuffer('image/png');
        const entry = 6 + index * 16;
        header[entry] = header[entry + 1] = size === 256 ? 0 : size;
        header.writeUInt16LE(1, entry + 4);
        header.writeUInt16LE(32, entry + 6);
        header.writeUInt32LE(data.length, entry + 8);
        header.writeUInt32LE(offset, entry + 12);
        offset += data.length;
        return data;
    });
    return Buffer.concat([header, ...frames]);
}

const icon = sleepingCat({iconOnly: true});
const illustration = sleepingCat({iconOnly: false});
fs.writeFileSync(path.join(__dirname, 'SleepingCat.png'), illustration.toBuffer('image/png'));
fs.writeFileSync(path.join(__dirname, 'AppIcon.png'), icon.toBuffer('image/png'));
fs.writeFileSync(path.join(__dirname, 'AppIcon.ico'), windowsIcon(icon));
