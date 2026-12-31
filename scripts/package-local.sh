#!/usr/bin/env bash
# Build the committed tree in isolation so old dist files cannot enter a release.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $(uname -s) == Darwin ]] || { echo 'Run on macOS to build both DMGs.' >&2; exit 1; }
git diff --quiet HEAD -- || { echo 'Commit tracked changes before packaging.' >&2; exit 1; }
export PATH="${LLVM_MINGW_ROOT:-$HOME/.local/opt/llvm-mingw}/bin:$PATH"
for target in x86_64 i686 aarch64; do
  for tool in clang++ windres; do
    command -v "$target-w64-mingw32-$tool" >/dev/null || {
      echo "Missing $target-w64-mingw32-$tool. Set LLVM_MINGW_ROOT or PATH." >&2
      exit 1
    }
  done
done

tree=$(git rev-parse 'HEAD^{tree}')
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git archive "$tree" | tar -xf - -C "$work"
out="$PWD/dist/local/v$(cat "$work/VERSION")"
cd "$work"
# This also builds and tests both DMGs and generates the shared Windows resources.
sh scripts/test-local.sh
for arch in x64 x86 arm64; do
  bash Windows/native/cross.sh quick "$arch"
done
node scripts/packages.cjs > dist/assets.txt
cd dist
packages=()
while IFS= read -r file; do packages+=("$file"); done < assets.txt
shasum -a 256 "${packages[@]}" > SHA256SUMS
mkdir -p "$out"
cp "${packages[@]}" SHA256SUMS "$out/"
cd "$out"
shasum -a 256 -c SHA256SUMS
echo "$tree" > SOURCE_TREE
echo "Local packages ready in $out"
