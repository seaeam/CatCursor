#!/usr/bin/env bash
# A normal push during packaging will not start another release job.
set -euo pipefail
cd "$(dirname "$0")/.."
GITHUB_REPOSITORY=local/test
GITHUB_SHA=build
version_on_disk=$(cat VERSION)

gh() {
  case "$*" in
    *"/commits/main "*) echo "$branch_head" ;;
    *"/compare/build...newer "*) echo "$relation" ;;
    *"/contents/VERSION?ref=newer "*) echo "$branch_version" ;;
    *"/releases?per_page=100 "*)
      # Stop safely at the existing release check.
      printf 'v%s\tfalse\tbuild\n' "$version_on_disk" ;;
    *) echo "Unexpected command: gh $*" >&2; return 1 ;;
  esac
}

check_release() {
  local branch_head=$1 relation=$2 branch_version=$3 output
  output=$(source scripts/release.sh)
  [[ $output == *"$4"* ]] || { echo "Unexpected release decision for $*: $output" >&2; exit 1; }
}
check_release build identical "$version_on_disk" 'already published'
check_release newer ahead "$version_on_disk" 'already published'
check_release newer ahead 'other-version' 'superseded'
check_release newer diverged "$version_on_disk" 'superseded'
echo 'Release eligibility after concurrent pushes OK'
