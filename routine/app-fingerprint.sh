#!/usr/bin/env bash
# Prints a short code that changes whenever the live app's page or styles change.
# Exits with an error (and prints no code) if the app can't be loaded properly.
set -euo pipefail
base="https://updatedhuddle.onrender.com"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

get() { curl -fsS --retry 3 --retry-delay 10 --max-time 90 -o "$2" "$base/$1"; }

get "" "$tmp/index.html"
grep -q "<title>Huddle Prototype</title>" "$tmp/index.html" || { echo "App did not load correctly" >&2; exit 1; }
get "assets/huddle-brand.css" "$tmp/brand.css"
get "assets/huddle-system.css" "$tmp/system.css"

cat "$tmp/index.html" "$tmp/brand.css" "$tmp/system.css" | { sha256sum 2>/dev/null || shasum -a 256; } | cut -c1-16
