#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm ci
npm test
npm run build
out="$(mktemp -d)"
app="$out/Payload/AirDex.app"
mkdir -p "$app"
cp -R dist "$app/www"
cp ios/{Info.plist,AppIcon*.png} "$app/"
xcrun --sdk iphoneos clang -arch arm64 -miphoneos-version-min=17.0 -fobjc-arc -O2 -Werror=implicit-function-declaration -fno-omit-frame-pointer -framework UIKit -framework Foundation -framework WebKit -Wl,-no_adhoc_codesign ios/AirDex.m -o "$app/AirDex"
plutil -lint "$app/Info.plist"
test -s "$app/www/index.html"
test -x "$app/AirDex"
(cd "$out" && zip -qry AirDex-unsigned.ipa Payload && unzip -tq AirDex-unsigned.ipa)
cp "$out/AirDex-unsigned.ipa" .
