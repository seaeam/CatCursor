// Both desktops run this bundled function in an isolated JS context.
// Release data is JSON, never executable source or a launch command.
function selectUpdate(json, installed, filename) {
    function build(version) {
        // Same bounds and ordering as scripts/version.cjs and CFBundleVersion.
        if (typeof version !== 'string' || !/^(0|[1-9]\d{0,3})\.(0|[1-9]\d?)\.(0|[1-9]\d?)$/.test(version))
            throw Error('Invalid version');
        const parts = version.split('.').map(Number);
        return parts[0]*10000 + parts[1]*100 + parts[2];
    }
    const release = JSON.parse(json);
    const tag = release.tag_name;
    if (release.draft !== false || release.prerelease !== false ||
        typeof tag !== 'string' || tag[0] !== 'v') throw Error('Not a stable release');
    const version = tag.slice(1);
    if (build(version) <= build(installed)) return 'current';

    const matches = release.assets.filter(a => a.name === filename);
    const asset = matches[0];
    const url = 'https://github.com/seaeam/CatCursor/releases/download/' + tag + '/' + filename;
    if (matches.length !== 1 || asset.state !== 'uploaded' || asset.browser_download_url !== url ||
        !Number.isInteger(asset.size) || asset.size <= 0 || asset.size > 32*1024*1024 ||
        typeof asset.digest !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(asset.digest))
        throw Error('Missing or invalid package');
    return [version, asset.size, asset.digest.slice(7)].join(' ');
}
