#!/usr/bin/env bash
set -euo pipefail

output=$1
mkdir -p "$output"

grep -Fq "from './core.js';" app.js
grep -Fq 'href="style.css"' index.html
grep -Fq 'src="app.js"' index.html

core_version=$(sha256sum core.js | cut -c1-16)
style_version=$(sha256sum style.css | cut -c1-16)
cp core.js style.css "$output/"
sed "s|from './core.js';|from './core.js?v=$core_version';|" app.js > "$output/app.js"
app_version=$(sha256sum "$output/app.js" | cut -c1-16)
sed -e "s|href=\"style.css\"|href=\"style.css?v=$style_version\"|" \
    -e "s|src=\"app.js\"|src=\"app.js?v=$app_version\"|" index.html > "$output/index.html"
