const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function parse(value) {
    if (!/^(0|[1-9]\d{0,3})\.(0|[1-9]\d?)\.(0|[1-9]\d?)$/.test(value))
        throw Error('Expected major.minor.patch within bundle version limits');
    return value.split('.').map(Number);
}
function compare(a, b) {
    const left = parse(a), right = parse(b);
    return left[0]-right[0] || left[1]-right[1] || left[2]-right[2];
}
function releaseEntry(log, version) {
    const sections = log.replace(/\r\n/g, '\n').split(/^## /m).slice(1);
    let previous, entry;
    for (const section of sections) {
        const match = section.match(/^\[([\d.]+)\] - \d{4}-\d{2}-\d{2}( · [^\n]+)?\n([\s\S]+)$/);
        if (!match || !match[3].trim()) throw Error('Missing dated changelog entry or release notes');
        parse(match[1]);
        if (!previous) {
            if (match[1] !== version) throw Error('First CHANGELOG.md entry must match VERSION');
            entry = {title: 'CatCursor v' + version + (match[2] || ''), body: match[3].trim()};
        } else if (compare(previous, match[1]) <= 0) throw Error('Changelog must be newest first');
        previous = match[1];
    }
    if (!entry) throw Error('No changelog entry');
    return entry;
}
function notes(log, version) {
    return releaseEntry(log, version).body;
}

function metadata(version) {
    const [major, minor, patch] = parse(version);
    const build = major*10000 + minor*100 + patch;
    const numeric = [major, minor, patch, 0].join(',');
    return {
        'Info.plist': [
            [/(<key>CFBundleShortVersionString<\/key>\s*<string>)[^<]+/, version],
            [/(<key>CFBundleVersion<\/key>\s*<string>)[^<]+/, String(build)]
        ],
        'Windows/native/app.rc': [
            [/(FILEVERSION\s+)[\d,]+/, numeric], [/(PRODUCTVERSION\s+)[\d,]+/, numeric],
            [/(VALUE "FileVersion", ")[^"]+/, version], [/(VALUE "ProductVersion", ")[^"]+/, version]
        ],
        'Windows/CatCursor.csproj': [[/(<Version>)[^<]+/, version]]
    };
}
function run(command, next) {
    const current = read('VERSION').trim();
    const version = command === 'bump' ? next : current;
    if (command === 'bump' && compare(version, current) <= 0) throw Error('Version must increase');
    if (!['bump','check','notes','title'].includes(command)) throw Error('Use check, notes, title or bump X.Y.Z');
    const {title, body} = releaseEntry(read('CHANGELOG.md'), version);
    const files = {'VERSION': version + '\n'};
    for (const [file, rules] of Object.entries(metadata(version))) {
        const source = read(file);
        files[file] = rules.reduce((text, [pattern, value]) => {
            if (!pattern.test(text)) throw Error('Missing metadata field in ' + file);
            return text.replace(pattern, (_, prefix) => prefix + value);
        }, source);
        if (command !== 'bump' && files[file] !== source) throw Error('Stale version in ' + file);
    }
    if (command === 'bump')
        for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(root, file), text);
    console.log(command === 'notes' ? body : command === 'title' ? title : version);
}
if (require.main === module) run(process.argv[2] || 'check', process.argv[3]);
module.exports = {compare, notes, metadata};
