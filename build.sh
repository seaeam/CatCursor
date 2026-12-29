#!/bin/zsh
set -eu
cd "${0:A:h}"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
app="$stage/猫猫光标.app"
icons="$stage/AppIcon.iconset"
mkdir -p "$app/Contents/"{MacOS,Resources} "$icons" dist
xcrun swift Assets/MakeIcon.swift "$stage/icon.png"
for size in 16 32 128 256 512; do
    sips -z $size $size "$stage/icon.png" --out "$icons/icon_${size}x${size}.png" >/dev/null
    sips -z $((size*2)) $((size*2)) "$stage/icon.png" --out "$icons/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$icons" -o "$app/Contents/Resources/AppIcon.icns"
cp Resources/{yarn,updates}.js macOS/{animals,Geometry,Appearance}.js LICENSE "$app/Contents/Resources/"
cp -R macOS/Sounds "$app/Contents/Resources/"
cp Info.plist "$app/Contents/"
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
    mkdir -p "$volume"
    ln -s /Applications "$volume/Applications"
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
    hdiutil create -quiet -fs HFS+ -format UDZO -volname "CatCursor $label" -srcfolder "$volume" "$stage/$name"
    mv "$stage/$name" "dist/$name"
    echo "Created dist/$name"
done
if [[ -d "dist/猫猫光标.app" ]]; then
    mv "dist/猫猫光标.app" "$stage/previous.app"
fi
ditto --norsrc --noextattr "$stage/$host/猫猫光标.app" "dist/猫猫光标.app"
codesign --verify --strict "dist/猫猫光标.app"
