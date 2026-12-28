#!/usr/bin/env bash
# Cross-build a self-contained x64 application with LLVM-MinGW.
set -eo pipefail
cd "$(dirname "$0")"
out=../../dist/native
mkdir -p "$out"
if [ "$1" != quick ]; then
    npm ci --no-audit --no-fund
    node pack.cjs "$out"
fi
x86_64-w64-mingw32-windres -c 65001 -I. app.rc -O coff -o "$out/app.o"
x86_64-w64-mingw32-clang++ -std=c++17 -O2 -Wall -Wextra -Wno-missing-field-initializers \
    -DUNICODE -D_UNICODE -D_WIN32_WINNT=0x0A00 -I"$out" -static -municode -mwindows \
    main.cpp "$out/app.o" -lchakrart -lgdiplus -lgdi32 -luser32 -lshell32 -lshlwapi \
    -lole32 -lshcore -lwinmm -lcomdlg32 -ladvapi32 -luuid -s -o "$out/CatCursor.exe"
