#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node scripts/version.cjs check)
tag="v$version"
repo="repos/$GITHUB_REPOSITORY"
head=$(gh api "$repo/commits/main" --jq .sha)
if [[ $head != "$GITHUB_SHA" ]]; then
  # Only a VERSION change starts another run. A normal push must not
  # cancel the pending release of a commit that is still on main.
  relation=$(gh api "$repo/compare/$GITHUB_SHA...$head" --jq .status)
  current=$(gh api "$repo/contents/VERSION?ref=$head" --jq '.content | @base64d')
  if [[ $relation != ahead || $current != "$version" ]]; then
    echo "A newer main commit superseded this run."
    exit 0
  fi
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
title=$(node scripts/version.cjs title)
node scripts/packages.cjs > dist/assets.txt
cd dist
packages=()
while IFS= read -r file; do packages+=("$file"); done < assets.txt
sha256sum "${packages[@]}" > SHA256SUMS
sha256sum -c SHA256SUMS

# Only reuse a partial draft created for this exact build. Never replace a
# published asset or bind a release to a tag at a different commit.
tags=$(gh api "$repo/git/matching-refs/tags/$tag" --jq '.[] | [.ref,.object.sha] | @tsv')
target=$(awk -v ref="refs/tags/$tag" '$1 == ref {print $2}' <<< "$tags")
if [[ -n $target && $target != "$GITHUB_SHA" ]]; then
  echo "Tag $tag already points elsewhere" >&2
  exit 1
fi
if [[ $existing == true ]]; then
  draft=$(awk -v tag="$tag" '$1 == tag {print $3}' <<< "$releases")
  [[ $draft == "$GITHUB_SHA" ]] || { echo "Unrelated release draft for $tag" >&2; exit 1; }
  gh release upload "$tag" "${packages[@]}" SHA256SUMS --clobber
else
  gh release create "$tag" --draft --target "$GITHUB_SHA" --title "$title" \
    --notes-file notes.md "${packages[@]}" SHA256SUMS
fi
gh release edit "$tag" --draft=false --latest
gh release view "$tag" --json url,assets --jq '.url, .assets[].name'
