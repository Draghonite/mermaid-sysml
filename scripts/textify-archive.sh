#!/usr/bin/env bash
set -euo pipefail

# Usage: ./scripts/textify-archive.sh <input-archive> <output-zip>
INPUT="$1"
OUTPUT="$2"

WORKDIR="$(mktemp -d)"
STAGE="$(mktemp -d)"
trap 'rm -rf "$WORKDIR" "$STAGE"' EXIT

case "$INPUT" in
  *.tar.gz|*.tgz) tar -xzf "$INPUT" -C "$WORKDIR" ;;
  *.zip|*.vsix)   unzip -q "$INPUT" -d "$WORKDIR" ;;
  *) echo "Unsupported archive: $INPUT" >&2; exit 1 ;;
esac

MANIFEST="$STAGE/__manifest-tsv.txt"
: > "$MANIFEST"

# Rename every file so its only extension is .txt and record exact mapping
while IFS= read -r -d '' file; do
  rel="${file#"$WORKDIR"/}"
  dir="$(dirname "$rel")"
  base="$(basename "$rel")"

  safe_base="${base//./-}.txt"
  if [[ "$dir" == "." ]]; then
    dest_rel="$safe_base"
  else
    dest_rel="$dir/$safe_base"
  fi

  # Handle rare collision where two files normalize to the same name
  counter=1
  while [[ -e "$STAGE/$dest_rel" ]]; do
    safe_base="${base//./-}-${counter}.txt"
    if [[ "$dir" == "." ]]; then
      dest_rel="$safe_base"
    else
      dest_rel="$dir/$safe_base"
    fi
    counter=$((counter + 1))
  done

  mkdir -p "$STAGE/$(dirname "$dest_rel")"
  cp "$file" "$STAGE/$dest_rel"
  printf '%s\t%s\n' "$rel" "$dest_rel" >> "$MANIFEST"
done < <(find "$WORKDIR" -type f -print0 | sort -z)

# Ship restore script as .txt as well so scanners don't strip it
cat << 'EOF' > "$STAGE/restore-sh.txt"
#!/usr/bin/env bash
set -euo pipefail

MANIFEST="__manifest-tsv.txt"
OUT_DIR="${1:-restored}"

if [[ ! -f "$MANIFEST" ]]; then
  echo "Run this script from the extracted archive root (missing $MANIFEST)." >&2
  exit 1
fi

mkdir -p "$OUT_DIR"
while IFS=$'\t' read -r orig_rel text_rel; do
  mkdir -p "$OUT_DIR/$(dirname "$orig_rel")"
  cp "$text_rel" "$OUT_DIR/$orig_rel"
done < "$MANIFEST"

echo "Restored all files into: $OUT_DIR"
EOF

chmod +x "$STAGE/restore-sh.txt"

(cd "$STAGE" && zip -qr "$OLDPWD/$OUTPUT" .)
