// Regenerate the checked-in artwork (icons, sleeping cat, and macOS DMG assets)
// with the same procedural rig and yarn renderer used by the application.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createRequire} = require('node:module');

const root = path.join(__dirname, '..');
const native = createRequire(path.join(root, 'Windows/native/package.json'));
const {createCanvas, GlobalFonts} = native('@napi-rs/canvas');

// Register a crisp CJK sans font when running on macOS.
const fontCandidates = [
    '/System/Library/AssetsV2/com_apple_MobileAsset_Font8/86ba2c91f017a3749571a82f2c6d890ac7ffb2fb.asset/AssetData/PingFang.ttc',
    '/System/Library/Fonts/PingFang.ttc',
    '/System/Library/Fonts/Hiragino Sans GB.ttc',
];
for (const candidate of fontCandidates) {
    if (fs.existsSync(candidate)) {
        GlobalFonts.registerFromPath(candidate, 'PingFang SC');
        break;
    }
}

function createPetVM() {
    const ctx = vm.createContext({
        Math, Float64Array, Float32Array, Uint8Array, Uint8ClampedArray, Int8Array, Int32Array, Uint32Array,
        Array, Object, Set, Map, Number, String, Boolean,
        isFinite, isNaN, console,
        OffscreenCanvas: function(w, h) { return createCanvas(w, h); },
        document: {createElement: () => createCanvas(1, 1)},
    });
    for (const rel of ['macOS/animals.js', 'Resources/yarn.js', 'macOS/Geometry.js',
        'macOS/PetPatterns.js', 'macOS/PetModels.js', 'macOS/PetPresence.js', 'macOS/Appearance.js']) {
        let code = fs.readFileSync(path.join(root, rel), 'utf8');
        if (rel === 'macOS/Geometry.js') {
            code = code.replace(/class OffscreenCanvas[\s\S]*$/, '');
        }
        vm.runInContext(code, ctx, {filename: rel});
    }
    vm.runInContext('this.appearance = appearance;', ctx);
    return ctx;
}
const petVM = createPetVM();

function attachShadowHelper(ctx) {
    ctx.pixelRatio = 2;
    ctx.shadow = function(x, y, r, a) {
        if (!a || r <= 0) return;
        this.save();
        const g = this.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(0,0,0,${a})`);
        g.addColorStop(0.55, `rgba(0,0,0,${a * 0.42})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        this.fillStyle = g;
        this.beginPath();
        this.arc(x, y, r, 0, Math.PI * 2);
        this.fill();
        this.restore();
    };
}

function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
}

function catEarCardPath(ctx, x, y, w, h, r, earW = 52, earH = 28, earInset = 56) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + earInset, y);
    ctx.quadraticCurveTo(x + earInset + earW * 0.35, y - earH * 1.15, x + earInset + earW * 0.65, y - earH * 0.85);
    ctx.quadraticCurveTo(x + earInset + earW * 0.9, y - earH * 0.45, x + earInset + earW, y);
    ctx.lineTo(x + w - earInset - earW, y);
    ctx.quadraticCurveTo(x + w - earInset - earW * 0.9, y - earH * 0.45, x + w - earInset - earW * 0.65, y - earH * 0.85);
    ctx.quadraticCurveTo(x + w - earInset - earW * 0.35, y - earH * 1.15, x + w - earInset, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
}

function drawChevron(ctx, x, y, size, {color = '#D49818', lineWidth = 5.5, angle = 0} = {}) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-size * 0.55, -size * 0.72);
    ctx.lineTo(size * 0.35, 0);
    ctx.lineTo(-size * 0.55, size * 0.72);
    ctx.stroke();
    ctx.restore();
}

function drawCenteredPill(ctx, cx, cy, text, {
    font = '500 22px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    fillStyle = 'rgba(246, 246, 244, 0.86)',
    strokeStyle = 'rgba(0, 0, 0, 0.06)',
    lineWidth = 2,
    textColor = '#525252',
    padX = 38,
    height = 56,
} = {}) {
    ctx.save();
    ctx.font = font;
    const textW = ctx.measureText(text).width;
    const pillW = Math.ceil(textW + padX * 2);
    const rx = cx - pillW / 2;
    const ry = cy - height / 2;
    roundRectPath(ctx, rx, ry, pillW, height, height / 2);
    ctx.fillStyle = fillStyle;
    ctx.fill();
    if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
    }
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 1);
    ctx.restore();
}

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

    // Center the cat in the transparent brand mark and include the mat in the full scene.
    petVM.appearance.configure('black', false, '');
    petVM.CatRig.coat = 'black';
    petVM.CatClips.animal = petVM.CatRig.animal;
    const yaw = -Math.PI / 4;
    const pose = petVM.CatClips.clips.sleep.pose(0.089, yaw);
    pose.root.yaw += yaw;
    const framing = iconOnly ? {x: 529, y: 743, scale: 13.2} : {x: 889, y: 625.25, scale: 8.45};
    petVM.CatRig.draw(ctx, pose, {...framing, coat: 'black', shadow: !iconOnly, fx: !iconOnly});
    return canvas;
}

// Warm-white rounded icon card + iconic golden oval mat + sleeping black cat.
// Shared visual language for both Windows AppIcon.ico and macOS AppIcon.icns.
function framedAppIcon(sleepingCatCanvas, {inset = 36} = {}) {
    const size = 1024;
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');
    const cardSize = size - inset * 2;
    const x = inset;
    const y = inset;
    const cx = size / 2;
    const cy = size / 2;
    const radius = cardSize * 0.225;

    ctx.save();
    roundRectPath(ctx, x, y, cardSize, cardSize, radius);
    const grad = ctx.createLinearGradient(x, y, x, y + cardSize);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(1, '#F2EFE8');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = '#EAB63B';
    ctx.beginPath();
    ctx.ellipse(cx, cy + cardSize * 0.15, cardSize * 0.39, cardSize * 0.175, 0, 0, Math.PI * 2);
    ctx.fill();

    const pad = cardSize * 0.085;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
        sleepingCatCanvas,
        x + pad,
        y + pad - cardSize * 0.02,
        cardSize - pad * 2,
        cardSize - pad * 2
    );

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.lineWidth = Math.max(6, cardSize * 0.014);
    roundRectPath(ctx, x + 3, y + 3, cardSize - 6, cardSize - 6, radius - 3);
    ctx.stroke();
    ctx.restore();
    return canvas;
}

// Custom mounted DMG volume icon (.VolumeIcon.icns source, 1024x1024 on Apple's 824x824 icon grid).
function volumeDiskIcon(sleepingCatCanvas) {
    const size = 1024;
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');
    const cardSize = 824;
    const x = 100;
    const y = 100;
    const cx = size / 2;
    const cy = size / 2;
    const radius = cardSize * 0.225;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.18)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 16;
    roundRectPath(ctx, x, y, cardSize, cardSize, radius);
    const g = ctx.createLinearGradient(x, y, x, y + cardSize);
    g.addColorStop(0, '#F8F8F6');
    g.addColorStop(0.72, '#E6E6E3');
    g.addColorStop(1, '#D0D0D4');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, x, y, cardSize, cardSize, radius);
    ctx.clip();

    // Metallic drive front lip
    ctx.fillStyle = '#D3D3D8';
    ctx.fillRect(x, y + cardSize * 0.80, cardSize, cardSize * 0.20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fillRect(x, y + cardSize * 0.80, cardSize, 8);

    // Subtle amber LED on drive lip
    ctx.beginPath();
    ctx.arc(x + cardSize * 0.80, y + cardSize * 0.90, cardSize * 0.032, 0, Math.PI * 2);
    ctx.fillStyle = '#EAB63B';
    ctx.fill();

    // Golden cushion + sleeping black cat embossed on the disk face
    ctx.fillStyle = '#EAB63B';
    ctx.beginPath();
    ctx.ellipse(cx, cy + cardSize * 0.08, cardSize * 0.34, cardSize * 0.145, 0, 0, Math.PI * 2);
    ctx.fill();

    const catSize = cardSize * 0.64;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sleepingCatCanvas, cx - catSize / 2, cy - catSize * 0.56, catSize, catSize);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 10;
    roundRectPath(ctx, x + 5, y + 5, cardSize - 10, cardSize - 10, radius - 5);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.lineWidth = 4;
    roundRectPath(ctx, x + 2, y + 2, cardSize - 4, cardSize - 4, radius - 2);
    ctx.stroke();
    ctx.restore();
    return canvas;
}

function drawYarnBall(ctx, {x, y, radius = 30}) {
    const yarn = petVM.createYarn();
    const elev = Math.sin(petVM.CatRig.ELEVATION);
    const cosE = Math.cos(petVM.CatRig.ELEVATION);
    yarn.b.r = radius;
    yarn.b.x = x;
    yarn.b.y = 0;
    yarn.b.z = (y + radius * cosE) / elev;
    yarn.b.tail = [];
    yarn.draw(ctx);
}

function makePullingCatPose() {
    const yaw = -Math.PI * 0.44;
    const pose = petVM.CatClips.clips.pawBoth.pose(0.26, yaw);
    pose.root.yaw += yaw;
    pose.root.pitch -= 0.16;
    pose.chest.y += 4;
    pose.head.pitch += 0.10;
    pose.head.yaw += 0.12;
    pose.legFL.y = 30;
    pose.legFL.z = 36;
    pose.legFL.x = 8.0;
    pose.legFL.curl = 0.25;
    pose.legFR.y = 21;
    pose.legFR.z = 35;
    pose.legFR.x = -8.0;
    pose.legFR.curl = 0.25;
    pose.legBL.y = 0;
    pose.legBR.y = 0;
    pose.tail.lift = 0.92;
    pose.tail.curlUp = 0.65;
    pose.eyes.lookX = -0.55;
    pose.eyes.lookY = 0.12;
    pose.eyes.focus = {x: -0.55, y: 0.12};
    return pose;
}

// macOS DMG installer background (660x420 pt -> 1320x840 @2x):
// Studio Mat palette + Cat-Ear Applications drop zone + Black Cat tugging golden yarn ball.
function dmgBackground2x(sleepingCatCanvas) {
    const W = 1320, H = 840;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#EEEEEE');
    bg.addColorStop(1, '#E5E5E3');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(246, 246, 244, 0.88)';
    ctx.lineWidth = 10;
    roundRectPath(ctx, 22, 22, W - 44, H - 44, 42);
    ctx.stroke();

    // Centered brand header: [sleeping cat] 猫猫光标 [CatCursor]
    const headerY = 104;
    const markW = 64, gap1 = 14, gap2 = 16, pillW = 148;
    ctx.font = '700 44px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    const titleW = ctx.measureText('猫猫光标').width;
    const totalW = markW + gap1 + titleW + gap2 + pillW;
    const startX = (W - totalW) / 2;

    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sleepingCatCanvas, startX, headerY - 36, markW, markW);

    ctx.fillStyle = '#0D0D0D';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('猫猫光标', startX + markW + gap1, headerY - 1);

    const pillX = startX + markW + gap1 + titleW + gap2;
    roundRectPath(ctx, pillX, headerY - 22, pillW, 44, 22);
    ctx.fillStyle = '#F6F6F4';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#4B4B4B';
    ctx.font = '700 22px "Avenir Next", "Helvetica Neue", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CatCursor', pillX + pillW / 2, headerY);

    ctx.fillStyle = '#5E5E5E';
    ctx.font = '500 24px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('你的光标是一只猫 · 拖入右侧文件夹即可安装', W / 2, 168);

    // Left App pedestal (centered at x=352, matching Finder Iloc x=176)
    // Right Cat-Ear Applications drop card (centered at x=968, matching Finder Iloc x=484)
    const cardW = 316, cardH = 346, cardY = 274;
    const leftCardX = 352 - cardW / 2;
    const rightCardX = 968 - cardW / 2;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.07)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 10;
    roundRectPath(ctx, leftCardX, cardY, cardW, cardH, 52);
    ctx.fillStyle = '#F6F6F4';
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    roundRectPath(ctx, leftCardX + 1.5, cardY + 1.5, cardW - 3, cardH - 3, 50.5);
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = 'rgba(180, 138, 36, 0.08)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 8;
    catEarCardPath(ctx, rightCardX, cardY, cardW, cardH, 52, 52, 28, 56);
    ctx.fillStyle = '#FBF7EA';
    ctx.fill();
    ctx.restore();

    ctx.save();
    catEarCardPath(ctx, rightCardX, cardY, cardW, cardH, 52, 52, 28, 56);
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = 4;
    ctx.strokeStyle = '#E5B031';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    // Center yarn tug-of-war bridge linking the App card -> cat -> golden yarn ball -> Applications card
    const catX = 636;
    const catY = 482;
    const catScale = 1.62;
    const yarnBallX = 736;
    const yarnBallY = 472;
    const yarnBallR = 30;

    attachShadowHelper(ctx);
    petVM.appearance.configure('black', true, '');
    petVM.CatRig.coat = 'black';
    petVM.CatClips.animal = petVM.CatRig.animal;
    const pose = makePullingCatPose();
    const m = petVM.CatRig.solve(pose);
    const pFL = petVM.CatRig.project(m.legFL.foot);
    const pFR = petVM.CatRig.project(m.legFR.foot);
    const gripX = catX + ((pFL.x + pFR.x) * 0.5) * catScale;
    const gripY = catY + ((pFL.y + pFR.y) * 0.5) * catScale;

    const strokeYarnPath = (buildPath) => {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        buildPath();
        ctx.strokeStyle = '#F6F6F3';
        ctx.lineWidth = 14;
        ctx.stroke();
        buildPath();
        ctx.strokeStyle = '#E9B53A';
        ctx.lineWidth = 6.5;
        ctx.stroke();
        ctx.restore();
    };

    const leftAnchorX = leftCardX + cardW;
    const leftAnchorY = 434;
    strokeYarnPath(() => {
        ctx.beginPath();
        ctx.moveTo(leftAnchorX - 2, leftAnchorY);
        ctx.quadraticCurveTo((leftAnchorX + gripX) * 0.5, (leftAnchorY + gripY) * 0.5 + 2, gripX + 6, gripY);
    });

    ctx.beginPath();
    ctx.arc(leftAnchorX, leftAnchorY, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#E9B53A';
    ctx.fill();
    ctx.strokeStyle = '#F6F6F3';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    strokeYarnPath(() => {
        ctx.beginPath();
        ctx.moveTo(catX + 10, catY + 12);
        ctx.quadraticCurveTo(682, 506, yarnBallX - 10, yarnBallY + 12);
    });

    const arrowTipX = rightCardX - 20;
    const arrowTipY = 446;
    strokeYarnPath(() => {
        ctx.beginPath();
        ctx.moveTo(yarnBallX + 14, yarnBallY + 10);
        ctx.quadraticCurveTo(772, 474, arrowTipX - 4, arrowTipY + 2);
    });

    drawYarnBall(ctx, {x: yarnBallX, y: yarnBallY, radius: yarnBallR});
    drawChevron(ctx, arrowTipX, arrowTipY, 15, {color: '#D49818', lineWidth: 5.5, angle: -0.52});

    petVM.appearance.draw(ctx, pose, {
        state: 'pawBoth',
        x: catX,
        y: catY,
        scale: catScale,
    });

    drawCenteredPill(ctx, W / 2, 718, '完成后请从「应用程序」打开  ·  Drag to install');
    return canvas;
}

function scaleCanvas(source, width, height) {
    const out = createCanvas(width, height);
    const ctx = out.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, height);
    return out;
}

// Windows accepts a PNG payload per resolution in an ICO directory.
function windowsIcon(icon) {
    const sizes = [16, 24, 32, 48, 64, 128, 256];
    const header = Buffer.alloc(6 + 16 * sizes.length);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(sizes.length, 4);
    let offset = header.length;
    const frames = sizes.map((size, index) => {
        const canvas = scaleCanvas(icon, size, size);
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

const catMark = sleepingCat({iconOnly: true});
const illustration = sleepingCat({iconOnly: false});
const appCard = framedAppIcon(catMark, {inset: 36});
const volumeIcon = volumeDiskIcon(catMark);
const dmg2x = dmgBackground2x(catMark);
const dmg1x = scaleCanvas(dmg2x, 660, 420);

fs.writeFileSync(path.join(__dirname, 'SleepingCat.png'), illustration.toBuffer('image/png'));
fs.writeFileSync(path.join(__dirname, 'AppIcon.png'), catMark.toBuffer('image/png'));
fs.writeFileSync(path.join(__dirname, 'AppIcon.ico'), windowsIcon(appCard));
fs.writeFileSync(path.join(__dirname, 'TrayIcon.ico'), windowsIcon(catMark));
fs.writeFileSync(path.join(__dirname, 'VolumeIcon.png'), volumeIcon.toBuffer('image/png'));
fs.writeFileSync(path.join(__dirname, 'DMGBackground.png'), dmg1x.toBuffer('image/png'));
fs.writeFileSync(path.join(__dirname, 'DMGBackground@2x.png'), dmg2x.toBuffer('image/png'));
