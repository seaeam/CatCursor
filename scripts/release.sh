#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node scripts/version.cjs check)
tag="v$version"
repo="repos/$GITHUB_REPOSITORY"
head=$(gh api "$repo/commits/main" --jq .sha)
if [[ $head != "$GITHUB_SHA" ]]; then
  echo "A newer main commit superseded this run."
  exit 0
fi
releases=$(gh api --paginate "$repo/releases?per_page=100" --jq '.[] | [.tag_name,.draft,.target_commitish] | @tsv')
existing=$(awk -v tag="$tag" '$1 == tag {print $2}' <<< "$releases")
if [[ $existing == false ]]; then
  echo "$tag is already published. Assets are immutable."
  exit 0
fi
latest=$(awk '$2 == "false" && $1 ~ /^v[0-9]+\.[0-9]+\.[0-9]+$/ {print substr($1,2)}' <<< "$releases" | sort -V | tail -1)
if [[ -n $latest && $(printf '%s\n' "$version" "$latest" | sort -V | tail -1) != "$version" ]]; then
  echo "Refusing to publish a version below $latest" >&2
  exit 1
fi
node scripts/version.cjs notes > dist/notes.md
cd dist
archives=(CatCursor-macOS-universal.zip CatCursor-Windows-x64.zip)
for file in "${archives[@]}"; do unzip -tq "$file"; done
sha256sum "${archives[@]}" > SHA256SUMS
sha256sum -c SHA256SUMS

# Only reuse a partial draft created for this exact build. Never replace a
# published asset or bind a release to a tag at an untested commit.
tags=$(gh api "$repo/git/matching-refs/tags/$tag" --jq '.[] | [.ref,.object.sha] | @tsv')
target=$(awk -v ref="refs/tags/$tag" '$1 == ref {print $2}' <<< "$tags")
if [[ -n $target && $target != "$GITHUB_SHA" ]]; then
  echo "Tag $tag already points elsewhere" >&2
  exit 1
fi
if [[ $existing == true ]]; then
  draft=$(awk -v tag="$tag" '$1 == tag {print $3}' <<< "$releases")
  [[ $draft == "$GITHUB_SHA" ]] || { echo "Unrelated release draft for $tag" >&2; exit 1; }
  gh release upload "$tag" "${archives[@]}" SHA256SUMS --clobber
else
  gh release create "$tag" --draft --target "$GITHUB_SHA" --title "CatCursor $tag" \
    --notes-file notes.md "${archives[@]}" SHA256SUMS
fi
gh release edit "$tag" --draft=false --latest
gh release view "$tag" --json url,assets --jq '.url, .assets[].name'
