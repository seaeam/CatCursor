const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {compare, notes} = require('../scripts/version.cjs');
const {assets, verify} = require('../scripts/packages.cjs');

test('release files are standalone binaries for the named architecture', () => {
    const pe = Buffer.alloc(256);
    pe.write('MZ');
    pe.writeUInt32LE(128, 0x3c);
    pe.write('PE', 128);
    const machines = {x86: 0x14c, x64: 0x8664, arm64: 0xaa64};
    for (const [arch, machine] of Object.entries(machines)) {
        pe.writeUInt16LE(machine, 132);
        for (const target of Object.keys(machines)) {
            const check = () => verify('CatCursor-Windows-' + target + '.exe', pe);
            if (arch === target) check();
            else assert.throws(check, /architecture/);
        }
    }
    const dmg = Buffer.alloc(1024);
    dmg.write('koly', 512);
    for (const arch of ['Apple-Silicon-arm64', 'Intel-x86_64']) {
        const name = 'CatCursor-macOS-' + arch + '.dmg';
        verify(name, dmg);
        assert.throws(() => verify(name, pe), /trailer/);
    }
    assert.equal(new Set(assets).size, 5);
    assert.throws(() => verify('CatCursor.zip', dmg), /Unexpected/);
});

test('download links in README and release notes match the published filenames', () => {
    const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    const version = read('VERSION').trim();
    const body = notes(read('CHANGELOG.md'), version);
    const root = 'https://github.com/seaeam/CatCursor/releases/';
    for (const name of [...assets, 'SHA256SUMS']) {
        assert.ok(read('README.md').includes('](' + root + 'latest/download/' + name + ')'), name);
        assert.ok(body.includes('](' + root + 'download/v' + version + '/' + name + ')'), name);
    }
});

test('release notes are scoped to the version and ordered numerically', () => {
    const entry = '## [0.10.0] - 2026-01-01\r\nNew\r\n';
    const older = '## [0.9.1] - 2025-12-01\nOld';
    assert.equal(notes(entry+older,'0.10.0'),'New');
    assert.throws(() => notes(entry+entry,'0.10.0'));
    assert.throws(() => notes(entry,'0.9.1'));
    assert.throws(() => compare('v1.0.0','0.1.0'));
    assert.throws(() => compare('0.01.0','0.1.0'));
});

test('bump synchronizes all manifests and rejects regressions and drift', t => {
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'cat-version-'));
    t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
    for (const name of ['scripts/version.cjs','Info.plist','Windows/native/app.rc','Windows/CatCursor.csproj']) {
        fs.mkdirSync(path.dirname(path.join(dir,name)),{recursive:true});
        fs.copyFileSync(path.join(__dirname,'..',name),path.join(dir,name));
    }
    const write = (name,data) => fs.writeFileSync(path.join(dir,name),data);
    const cli = (...args) => execFileSync(process.execPath,['scripts/version.cjs',...args],
        {cwd:dir,encoding:'utf8',stdio:'pipe'}).trim();
    write('VERSION','0.1.0\n');
    write('CHANGELOG.md','## [0.2.3] - 2026-01-01\nChanges\n');
    assert.equal(cli('bump','0.2.3'),'0.2.3');
    assert.equal(cli('check'),'0.2.3');
    assert.equal(cli('notes'),'Changes');
    assert.equal(cli('title'),'CatCursor v0.2.3');
    write('CHANGELOG.md','## [0.2.3] - 2026-01-01 · 宠物动作\r\n\r\nChanges\r\n');
    assert.equal(cli('title'),'CatCursor v0.2.3 · 宠物动作');
    assert.equal(cli('notes'),'Changes');
    assert.throws(() => cli('bump','0.2.2'));
    const rc = fs.readFileSync(path.join(dir,'Windows/native/app.rc'),'utf8');
    assert.match(rc,/FILEVERSION 0,2,3,0/);
    write('Windows/native/app.rc',rc.replace('0,2,3,0','0,1,0,0'));
    assert.throws(() => cli('check'));
});
