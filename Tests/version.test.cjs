const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {compare, notes} = require('../scripts/version.cjs');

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
    assert.throws(() => cli('bump','0.2.2'));
    const rc = fs.readFileSync(path.join(dir,'Windows/native/app.rc'),'utf8');
    assert.match(rc,/FILEVERSION 0,2,3,0/);
    write('Windows/native/app.rc',rc.replace('0,2,3,0','0,1,0,0'));
    assert.throws(() => cli('check'));
});
