#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node scripts/version.cjs check
bash Tests/release.sh
host=$(uname -s)
case "$host" in
    MINGW*|MSYS*|CYGWIN*)
        # The native build also installs dependencies and generates motion.js.
        powershell.exe -NoProfile -File scripts/test-windows.ps1
        ;;
    *)
        npm ci --prefix Windows/native --prefer-offline --no-audit --no-fund
        node Windows/native/pack.cjs
        "${CXX:-c++}" -std=c++17 Tests/animation.cpp -o dist/animation
        dist/animation
        ;;
esac
node --test Tests/*.cjs
if [ "$host" = Darwin ]; then
    zsh build.sh --release
    bash scripts/test-macos.sh
fi
