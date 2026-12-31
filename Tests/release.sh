#!/usr/bin/env bash
# Use tiny stand-ins for release binaries. Never contact GitHub from this test.
set -euo pipefail
cd "$(dirname "$0")/.."
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
mkdir -p "$fixture"/{scripts,Windows/native}
cp scripts/{release.sh,packages.cjs,version.cjs} "$fixture/scripts/"
cp VERSION CHANGELOG.md Info.plist "$fixture/"
cp Windows/native/app.rc "$fixture/Windows/native/"
cp Windows/CatCursor.csproj "$fixture/Windows/"
cd "$fixture"
version_on_disk=$(cat VERSION)
dir="dist/local/v$version_on_disk"
mkdir -p "$dir"
echo tree > "$dir/SOURCE_TREE"
node <<'NODE'
const fs=require('node:fs'), crypto=require('node:crypto');
const {assets}=require('./scripts/packages.cjs');
const version=fs.readFileSync('VERSION','utf8').trim();
const [major,minor,patch]=version.split('.').map(Number);
const dir='dist/local/v'+version+'/';
const manifest=assets.map(name=>{
    const b=Buffer.alloc(1024);
    if (name.endsWith('.dmg')) b.write('koly',512);
    else {
        b.write('MZ'); b.writeUInt32LE(128,60); b.write('PE',128);
        b.writeUInt16LE({x64:0x8664,x86:0x14c,arm64:0xaa64}[name.split('-').pop().split('.')[0]],132);
        b.write('bd04effe00000100',256,'hex');
        b.writeUInt32LE(major*65536+minor,272); b.writeUInt32LE(patch*65536,276);
    }
    fs.writeFileSync(dir+name,b);
    return crypto.createHash('sha256').update(b).digest('hex')+'  '+name+'\n';
});
fs.writeFileSync(dir+'SHA256SUMS',manifest.join(''));
NODE

git() {
  case "$*" in
    'diff --quiet HEAD --') ;;
    'rev-parse HEAD') echo build ;;
    'rev-parse HEAD^{tree}') echo tree ;;
    *) echo "Unexpected command: git $*" >&2; return 1 ;;
  esac
}
gh() {
  case "$*" in
    "repo view "*) echo local/test ;;
    *"/commits/main "*) echo "$branch_head" ;;
    *"/compare/build...newer "*) echo "$relation" ;;
    *"/contents/VERSION?ref=newer "*) echo "$branch_version" ;;
    *"/releases?per_page=100 "*)
      if [[ $published == yes ]]; then printf 'v%s\tfalse\tbuild\n' "$version_on_disk"; fi ;;
    *"/git/matching-refs/tags/"*) ;;
    "release create "*) [[ $* == *"--draft --target build"* && ${!#} == SHA256SUMS ]]
      [[ $(grep -c '^' SHA256SUMS) == 5 && -s notes.md ]]
      for file in CatCursor-*; do [[ " $* " == *" $file "* ]]; done ;;
    "release edit "*) [[ $* == *"--draft=false --latest"* ]] ;;
    "release view "*) echo "Local files published" ;;
    *) echo "Unexpected command: gh $*" >&2; return 1 ;;
  esac
}

check_release() {
  local branch_head=$1 relation=$2 branch_version=$3 output
  output=$(source scripts/release.sh "")
  [[ $output == *"$4"* ]] || { echo "Unexpected release decision for $*: $output" >&2; exit 1; }
}
published=yes
check_release build identical "$version_on_disk" 'already published'
check_release newer ahead "$version_on_disk" 'already published'
check_release newer ahead 'other-version' 'superseded'
check_release newer diverged "$version_on_disk" 'superseded'
published=no
check_release build identical "$version_on_disk" 'Local files published'

reject_package() {
  local status
  set +e
  (source scripts/release.sh --verify) > result.log 2>&1
  status=$?
  set -e
  [[ $status != 0 ]] && grep -q "$1" result.log || { cat result.log; exit 1; }
}
echo other > "$dir/SOURCE_TREE"
reject_package 'No matching local packages'
echo tree > "$dir/SOURCE_TREE"
cp "$dir/SHA256SUMS" original
head -n 4 original > "$dir/SHA256SUMS"
reject_package 'checksums do not match'
cp original "$dir/SHA256SUMS"
echo changed >> "$dir/CatCursor-Windows-x64.exe"
reject_package 'checksums do not match'
node -e 'const fs=require("fs"),name=process.argv[1],b=fs.readFileSync(name); b[272]^=1; fs.writeFileSync(name,b)' "$dir/CatCursor-Windows-x64.exe"
reject_package 'Wrong Windows product version'
echo 'Local packages, upload, missing checksums, stale files and concurrent pushes OK'
