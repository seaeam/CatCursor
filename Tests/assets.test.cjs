const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function readPngSize(file) {
    const buf = fs.readFileSync(path.join(root, file));
    assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file} must be PNG`);
    return {width: buf.readUInt32BE(16), height: buf.readUInt32BE(20)};
}

function verifyIco(file, expectedSizes) {
    const buf = fs.readFileSync(path.join(root, file));
    assert.equal(buf.readUInt16LE(0), 0, `${file} reserved header`);
    assert.equal(buf.readUInt16LE(2), 1, `${file} icon type`);
    const count = buf.readUInt16LE(4);
    assert.equal(count, expectedSizes.length, `${file} frame count`);
    for (let i = 0; i < count; i++) {
        const entry = 6 + i * 16;
        const w = buf[entry] === 0 ? 256 : buf[entry];
        const h = buf[entry + 1] === 0 ? 256 : buf[entry + 1];
        const len = buf.readUInt32LE(entry + 8);
        const off = buf.readUInt32LE(entry + 12);
        assert.equal(w, expectedSizes[i], `${file} frame ${i} width`);
        assert.equal(h, expectedSizes[i], `${file} frame ${i} height`);
        assert.equal(buf.subarray(off, off + 8).toString('hex'), '89504e470d0a1a0a', `${file} frame ${i} PNG`);
        assert.equal(buf.readUInt32BE(off + 16), w);
        assert.equal(buf.readUInt32BE(off + 20), h);
        assert.ok(off + len <= buf.length);
    }
}

test('DMG background, volume icon, and app brand assets have expected dimensions', () => {
    assert.deepEqual(readPngSize('Assets/AppIcon.png'), {width: 1024, height: 1024});
    assert.deepEqual(readPngSize('Assets/VolumeIcon.png'), {width: 1024, height: 1024});
    assert.deepEqual(readPngSize('Assets/DMGBackground.png'), {width: 660, height: 420});
    assert.deepEqual(readPngSize('Assets/DMGBackground@2x.png'), {width: 1320, height: 840});
});

test('Windows app and tray ICO files contain matching multi-resolution PNG frames and are wired in app.rc', () => {
    const sizes = [16, 24, 32, 48, 64, 128, 256];
    verifyIco('Assets/AppIcon.ico', sizes);
    verifyIco('Assets/TrayIcon.ico', sizes);
    const rc = fs.readFileSync(path.join(root, 'Windows/native/app.rc'), 'utf8');
    assert.match(rc, /101 ICON "\.\.\/\.\.\/Assets\/AppIcon\.ico"/);
    assert.match(rc, /106 ICON "\.\.\/\.\.\/Assets\/TrayIcon\.ico"/);
    assert.match(rc, /104 RCDATA "\.\.\/\.\.\/Assets\/AppIcon\.png"/);
    const mainCpp = fs.readFileSync(path.join(root, 'Windows/native/main.cpp'), 'utf8');
    assert.match(mainCpp, /tray\.hIcon = LoadIcon\(inst, MAKEINTRESOURCE\(106\)\);/);
});
