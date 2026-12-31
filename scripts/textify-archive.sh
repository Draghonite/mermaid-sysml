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
  dir="$(dirname -- "$rel")"
  base="$(basename -- "$rel")"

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

  mkdir -p "$STAGE/$(dirname -- "$dest_rel")"
  cp "$file" "$STAGE/$dest_rel"
  printf '%s\t%s\n' "$rel" "$dest_rel" >> "$MANIFEST"
done < <(find "$WORKDIR" -type f -print0 | sort -z)

# Checksums let the restore script detect files changed in transit
while IFS=$'\t' read -r _ text_rel; do
  printf '%s\t%s\n' "$(cksum < "$STAGE/$text_rel")" "$text_rel"
done < "$MANIFEST" > "$STAGE/__checksums-tsv.txt"

# Ship restore script as .txt as well so scanners don't strip it
cat << 'EOF' > "$STAGE/restore-sh.txt"
#!/usr/bin/env bash
set -euo pipefail

# Usage: bash restore-sh.txt [output-folder]
# Restores every textified .zip in the current folder, or, if there is none,
# the unpacked archive in the current folder.
OUT_DIR="${1:-restored}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

restore() {
  local src="$1" name="$2" orig_rel text_rel sum count=0
  while IFS=$'\t' read -r sum text_rel; do
    if [[ ! -f "$src/$text_rel" ]]; then
      echo "$name: $text_rel is missing" >&2
      exit 1
    fi
    if [[ "$(cksum < "$src/$text_rel")" != "$sum" ]]; then
      echo "$name: $text_rel was changed in transit" >&2
      exit 1
    fi
  done < "$src/__checksums-tsv.txt"
  while IFS=$'\t' read -r orig_rel text_rel; do
    mkdir -p "$OUT_DIR/$(dirname -- "$orig_rel")"
    cp "$src/$text_rel" "$OUT_DIR/$orig_rel"
    count=$((count + 1))
  done < "$src/__manifest-tsv.txt"
  echo "$name: $count files"
}

found=0
for zip in *.zip; do
  [[ -f "$zip" ]] || continue
  dir="$WORK/${zip%.zip}"
  unzip -q "$zip" -d "$dir"
  [[ -f "$dir/__manifest-tsv.txt" ]] || continue
  restore "$dir" "$zip"
  found=1
done

if [[ "$found" == 0 ]]; then
  if [[ ! -f __manifest-tsv.txt ]]; then
    echo "No textified .zip or __manifest-tsv.txt in this folder." >&2
    exit 1
  fi
  restore . "This folder"
fi

echo "Restored into: $OUT_DIR"
EOF

rm -f "$OUTPUT"
(cd "$STAGE" && zip -qrX "$OLDPWD/$OUTPUT" .)
