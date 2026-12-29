#!/bin/bash
# Validate both distribution images, then run the host's native application.
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
mount="$work/volume"
mkdir "$mount"
mounted=false
cleanup() {
    if $mounted; then hdiutil detach -quiet "$mount" || return; fi
    rmdir "$mount" "$work"
}
trap cleanup EXIT
for item in Apple-Silicon-arm64 Intel-x86_64; do
    arch=${item##*-}
    dmg="dist/CatCursor-macOS-$item.dmg"
    hdiutil verify -quiet "$dmg"
    hdiutil attach -quiet -nobrowse -readonly -mountpoint "$mount" "$dmg"
    mounted=true
    app="$mount/猫猫光标.app"
    codesign --verify --strict "$app"
    test -f "$app/Contents/Resources/MenuBarIcon.png"
    test -s "$mount/.DS_Store"
    test -s "$mount/.VolumeIcon.icns"
    test -s "$mount/.background/background.tiff"
    test "$(tiffutil -info "$mount/.background/background.tiff" | grep -c '^Directory at ')" -eq 2
    test "$(readlink "$mount/Applications")" = /Applications
    test "$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")" = "$(cat VERSION)"
    test "$(lipo -archs "$app/Contents/MacOS/CatCursor")" = "$arch"
    echo "$item signature, version and architecture OK"
    if [[ $arch == "$(uname -m)" ]]; then
        ditto "$app" "dist/test-$arch/猫猫光标.app"
    fi
    hdiutil detach -quiet "$mount"
    mounted=false
done
bin="dist/test-$(uname -m)/猫猫光标.app/Contents/MacOS/CatCursor"
mkdir -p dist/test-images
"$bin" --self-test --test-controls --offscreen
CAT_TEST_SETTINGS="$PWD/dist/test-images" "$bin" --self-test --all-poses
cp Resources/updates.js dist/
xcrun swiftc macOS/UpdatePackage.swift Tests/UpdatePackageTest.swift -o dist/update-test
dist/update-test
