#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
case ${1:-} in
  ''|--verify) ;;
  *) echo "Usage: bash scripts/release.sh [--verify]" >&2; exit 2 ;;
esac
git diff --quiet HEAD -- || { echo 'Commit tracked changes before releasing.' >&2; exit 1; }
commit=$(git rev-parse HEAD)
version=$(node scripts/version.cjs check)
tag="v$version"
dir="dist/local/$tag"
if [[ ! -f "$dir/SOURCE_TREE" || $(cat "$dir/SOURCE_TREE") != "$(git rev-parse 'HEAD^{tree}')" ]]; then
  echo "No matching local packages. Run bash scripts/package-local.sh first." >&2
  exit 1
fi
names=$(node scripts/packages.cjs "$dir" --verify)
packages=()
while IFS= read -r file; do packages+=("$file"); done <<< "$names"
echo "Verified ${#packages[@]} local packages for $tag."
[[ ${1:-} != --verify ]] || exit 0

repository=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
export GH_REPO="$repository"
repo="repos/$repository"
head=$(gh api "$repo/commits/main" --jq .sha)
if [[ $head != "$commit" ]]; then
  # Allow later changes on main only if this commit is still on main at the same version.
  relation=$(gh api "$repo/compare/$commit...$head" --jq .status)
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
node scripts/version.cjs notes > "$dir/notes.md"
title=$(node scripts/version.cjs title)
cd "$dir"

# Only reuse a partial draft created for this exact build. Never replace a
# published asset or bind a release to a tag at a different commit.
tags=$(gh api "$repo/git/matching-refs/tags/$tag" --jq '.[] | [.ref,.object.sha] | @tsv')
target=$(awk -v ref="refs/tags/$tag" '$1 == ref {print $2}' <<< "$tags")
if [[ -n $target && $target != "$commit" ]]; then
  echo "Tag $tag already points elsewhere" >&2
  exit 1
fi
if [[ $existing == true ]]; then
  draft=$(awk -v tag="$tag" '$1 == tag {print $3}' <<< "$releases")
  [[ $draft == "$commit" ]] || { echo "Unrelated release draft for $tag" >&2; exit 1; }
  gh release upload "$tag" "${packages[@]}" SHA256SUMS --clobber
else
  gh release create "$tag" --draft --target "$commit" --title "$title" \
    --notes-file notes.md "${packages[@]}" SHA256SUMS
fi
gh release edit "$tag" --draft=false --latest
gh release view "$tag" --json url,assets --jq '.url, .assets[].name'
