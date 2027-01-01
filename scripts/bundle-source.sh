#!/usr/bin/env bash
set -euo pipefail

# Usage: ./scripts/bundle-source.sh
# Writes one textified .zip per source folder, plus one for the root files,
# to dist/source, then restores them and compares the result with the commit.
cd "$(dirname "$0")/.."

OUT="dist/source"
FOLDERS=(dev extensions scripts src tests)
PREFIX="mermaid-sysml-$(node -p "require('./package.json').version.replaceAll('.', '-')")"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
rm -rf "$OUT"
mkdir -p "$OUT" "$WORK/expected"

bundle() {
  local name="$1"
  shift
  git archive --format=zip -o "$WORK/$name.zip" HEAD -- "$@"
  unzip -q "$WORK/$name.zip" -d "$WORK/expected"
  bash scripts/textify-archive.sh "$WORK/$name.zip" "$OUT/$PREFIX-$name.zip"
}

for folder in "${FOLDERS[@]}"; do
  bundle "$folder" "$folder" ':(exclude)*.pdf' ':(exclude)*.png'
done

ROOT_FILES=()
while IFS= read -r file; do
  ROOT_FILES+=("$file")
done < <(git ls-tree HEAD | awk -F'\t' '$1 ~ / blob / { print $2 }')
bundle root "${ROOT_FILES[@]}"

unzip -p "$OUT/$PREFIX-root.zip" restore-sh.txt > "$WORK/restore-sh.txt"
(cd "$OUT" && bash "$WORK/restore-sh.txt" "$WORK/actual")
diff -r "$WORK/expected" "$WORK/actual"
echo "Verified: the bundles in $OUT restore to the same files as the commit."
