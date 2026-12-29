const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const {assets} = require('../scripts/packages.cjs');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../Resources/updates.js'), 'utf8'), context);
function release(version = '0.10.0') {
    return {tag_name: 'v'+version, draft:false, prerelease:false,
        assets: assets.map((name,i) => ({
            name, state:'uploaded', size: 1024+i, digest:'sha256:'+String(i).repeat(64),
            browser_download_url:'https://github.com/seaeam/CatCursor/releases/download/v'+version+'/'+name
        }))};
}
const select = (data, version = '0.9.9', name = assets[0]) =>
    context.selectUpdate(JSON.stringify(data), version, name);

test('update selects the exact package for each build, orders versions numerically and never downgrades', () => {
    assets.forEach((name,i) => assert.equal(select(release(), '0.9.9', name),
        ['0.10.0',1024+i,String(i).repeat(64)].join(' ')));
    assert.equal(select(release(), '0.10.0'), 'current');
    assert.equal(select(release(), '1.0.0'), 'current');
    assert.equal(select(release('0.9.10')).split(' ')[0], '0.9.10');
});

test('rejects drafts, prereleases, malformed versions and untrusted assets', () => {
    for (const changes of [{draft:true}, {prerelease:true}, {tag_name: '0.10.0'}, {assets:[]}])
        assert.throws(() => select({...release(), ...changes}));
    for (const version of ['0.12.0-beta','0.10.00','0.12.100','1.0','2.0.1/path'])
        assert.throws(() => select(release(version)));
    for (const changes of [{size:0}, {size:1.5}, {size:1e9}, {digest:null}, {digest:'sha256:xyz'},
            {state:'open'}, {browser_download_url:'https://example.org/download'}, {name:assets[1]}]) {
        const r = release();
        Object.assign(r.assets[0], changes);
        assert.throws(() => select(r));
    }
    const duplicate = release();
    duplicate.assets.push(duplicate.assets[0]);
    assert.throws(() => select(duplicate));
    assert.throws(() => context.selectUpdate('not json', '0.1.0', assets[0]));
});
