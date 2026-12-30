#!/bin/zsh
set -eu
cd "${0:A:h}"
stage=$(mktemp -d)
mounted=""
cleanup() {
    if [[ -n "$mounted" ]]; then
        hdiutil detach -quiet -force "$mounted" >/dev/null 2>&1 || true
    fi
    rm -rf "$stage"
}
trap cleanup EXIT

make_icns() {
    local src="$1"
    local out="$2"
    local iconset="$stage/iconset-$(basename "$out" .icns).iconset"
    mkdir -p "$iconset"
    for size in 16 32 128 256 512; do
        sips -z $size $size "$src" --out "$iconset/icon_${size}x${size}.png" >/dev/null
        sips -z $((size*2)) $((size*2)) "$src" --out "$iconset/icon_${size}x${size}@2x.png" >/dev/null
    done
    iconutil -c icns "$iconset" -o "$out"
}

app="$stage/猫猫光标.app"
mkdir -p "$app/Contents/"{MacOS,Resources} dist
xcrun swift Assets/MakeIcon.swift "$stage/icon.png"
make_icns "$stage/icon.png" "$app/Contents/Resources/AppIcon.icns"
cp Assets/AppIcon.png "$app/Contents/Resources/MenuBarIcon.png"
cp Resources/{yarn,updates}.js macOS/{animals,Geometry,PetPatterns,PetModels,PetPresence,Appearance}.js macOS/Motion/*.js LICENSE "$app/Contents/Resources/"
cp -R macOS/Sounds "$app/Contents/Resources/"
cp Info.plist "$app/Contents/"

# Prepare shared Retina DMG background TIFF and custom volume icon.
dmg_bg="$stage/background.tiff"
tiffutil -cathidpicheck Assets/DMGBackground.png Assets/DMGBackground@2x.png -out "$dmg_bg" >/dev/null
vol_icns="$stage/VolumeIcon.icns"
make_icns Assets/VolumeIcon.png "$vol_icns"

host=$(uname -m)
case ${1:-} in
    --release) targets=(arm64 x86_64) ;;
    '') targets=("$host") ;;
    *) echo 'Usage: zsh build.sh [--release]' >&2; exit 2 ;;
esac

for arch in "$targets[@]"; do
    case $arch in
        arm64) label=Apple-Silicon-arm64 ;;
        x86_64) label=Intel-x86_64 ;;
        *) exit 2 ;;
    esac
    volume="$stage/$arch"
    mkdir -p "$volume/.background"
    ln -s /Applications "$volume/Applications"
    cp "$dmg_bg" "$volume/.background/background.tiff"
    cp "$vol_icns" "$volume/.VolumeIcon.icns"
    package="$volume/猫猫光标.app"
    ditto --norsrc --noextattr "$app" "$package"
    binary="$package/Contents/MacOS/CatCursor"
    xcrun swiftc -O -target "$arch-apple-macosx14.0" -whole-module-optimization main.swift macOS/*.swift -o "$binary"
    strip -x "$binary"
    [[ $(lipo -archs "$binary") == "$arch" ]]
    xattr -cr "$package"
    codesign --force --sign - --options runtime --entitlements macOS/CatCursor.entitlements "$package"
    codesign --verify --strict "$package"

    name="CatCursor-macOS-$label.dmg"
    volname="猫猫光标"
    rw="$stage/$arch-rw.dmg"
    mount="$stage/mount-$arch"
    mkdir -p "$mount"
    size_kb=$(du -sk "$volume" | awk '{print $1 + 16384}')
    hdiutil create -quiet -fs HFS+ -format UDRW -size "${size_kb}k" -volname "$volname" -srcfolder "$volume" "$rw"
    hdiutil attach -quiet -readwrite -noverify -noautoopen -nobrowse -mountpoint "$mount" "$rw"
    mounted="$mount"
    xcrun swift Assets/StyleDMG.swift "$mount" "$volname"
    rm -rf "$mount/.fseventsd"
    sync
    hdiutil detach -quiet "$mount"
    mounted=""
    hdiutil convert -quiet "$rw" -format UDZO -imagekey zlib-level=9 -o "$stage/$name"
    rm -f "$rw"
    mv "$stage/$name" "dist/$name"
    echo "Created dist/$name"
done
if [[ -d "dist/猫猫光标.app" ]]; then
    mv "dist/猫猫光标.app" "$stage/previous.app"
fi
ditto --norsrc --noextattr "$stage/$host/猫猫光标.app" "dist/猫猫光标.app"
codesign --verify --strict "dist/猫猫光标.app"
