#!/bin/bash
# Build Chat Xm from a clean clone, with no arguments.
#
# aapt2 + a Java compiler + d8 + zipalign; the version comes from VERSION and is
# stamped into the manifest the build links, so the package cannot claim a
# version the repo does not say.
#
# Signing is optional: SIGNING_B64 (CI secret, JSON bundle) or KEYSTORE + KS_PASS
# + KEY_ALIAS signs it; without either the same APK comes out unsigned. A new
# keystore is never generated here — that would silently change the app's
# signature and force every installed copy to be uninstalled first.
set -euo pipefail
cd "$(dirname "$0")"

V=$(tr -d ' \n\r\t' < VERSION)
IFS=. read -r MA MI PA <<< "${V}.0"
CODE=$(( MA * 10000 + MI * 100 + PA ))

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
BT=$(ls -d "$SDK"/build-tools/*/ 2>/dev/null | sort -V | tail -1); BT=${BT%/}
PLAT=$(ls "$SDK"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1)
if [ -z "${BT:-}" ] || [ -z "${PLAT:-}" ]; then
  echo "no Android SDK found: set ANDROID_HOME to an SDK with build-tools and a platform" >&2
  exit 1
fi

rm -rf out dist build && mkdir -p out/gen out/classes out/dex dist build

echo "[1/6] manifest with the version from VERSION"
python3 - "$V" "$CODE" <<'PY'
import re, sys
v, code = sys.argv[1], sys.argv[2]
src = open('AndroidManifest.xml', encoding='utf-8').read()
out, n1 = re.subn(r'android:versionName="[^"]*"', 'android:versionName="%s"' % v, src)
out, n2 = re.subn(r'android:versionCode="[0-9]+"', 'android:versionCode="%s"' % code, out)
if n1 != 1 or n2 != 1:
    sys.exit('AndroidManifest.xml: expected exactly one versionName and one versionCode')
open('out/AndroidManifest.xml', 'w', encoding='utf-8').write(out)
print('manifest: versionName %s versionCode %s' % (v, code))
PY

echo "[2/6] aapt2 compile + link"
"$BT/aapt2" compile --dir res -o out/res.zip
"$BT/aapt2" link -o out/base.apk -I "$PLAT" \
  --manifest out/AndroidManifest.xml -R out/res.zip --java out/gen --auto-add-overlay \
  --min-sdk-version 23 --target-sdk-version 34

echo "[3/6] compile"
find src out/gen -name '*.java' > out/sources.txt
if [ -n "${ECJ:-}" ] && [ -f "${ECJ}" ]; then
  java -jar "$ECJ" -source 8 -target 8 -encoding UTF-8 -nowarn -classpath "$PLAT" -d out/classes @out/sources.txt
else
  javac -nowarn -encoding UTF-8 -source 8 -target 8 -classpath "$PLAT" -d out/classes @out/sources.txt
fi

echo "[4/6] d8"
(cd out/classes && zip -q -r ../classes.jar .)
"$BT/d8" --lib "$PLAT" --min-api 23 --release --output out/dex out/classes.jar

echo "[5/6] package and align"
cp out/base.apk out/unsigned.apk
touch -t 198001010000 out/dex/classes.dex
(cd out && zip -q -X -j unsigned.apk dex/classes.dex)
(cd . && zip -q -r out/unsigned.apk assets)
[ -d lib ] && zip -q -r out/unsigned.apk lib
"$BT/zipalign" -f -p 4 out/unsigned.apk out/aligned.apk

echo "[6/6] sign"
APK="dist/ChatXm-$V.apk"
if [ -n "${SIGNING_B64:-}" ]; then
  case "$SIGNING_B64" in
    \{*) printf '%s' "$SIGNING_B64" > out/signing.bin ;;
    *) printf '%s' "$SIGNING_B64" | base64 -d > out/signing.bin ;;
  esac
  if python3 tools/read-signing.py out/signing.bin; then
    KS=build/ks.jks; KSPASS=file:build/kspass; KPASS=file:build/keypass; ALIAS=$(cat build/alias)
  elif [ -n "${KS_PASS:-}" ] && [ -n "${KEY_ALIAS:-}" ]; then
    mv out/signing.bin out/ks.jks
    KS=out/ks.jks; KSPASS="pass:${KS_PASS}"; KPASS="pass:${KEY_PASS:-$KS_PASS}"; ALIAS=${KEY_ALIAS}
  else
    echo "SIGNING_B64 holds a keystore but no password came with it: building unsigned" >&2
    KS=""
  fi
elif [ -n "${KEYSTORE:-}" ]; then
  KS=$KEYSTORE; KSPASS="pass:${KS_PASS:?set KS_PASS}"; KPASS="pass:${KEY_PASS:-$KS_PASS}"; ALIAS=${KEY_ALIAS:?set KEY_ALIAS}
else
  KS=""
fi

if [ -n "$KS" ]; then
  "$BT/apksigner" sign --ks "$KS" --ks-pass "$KSPASS" --key-pass "$KPASS" --ks-key-alias "$ALIAS" \
    --min-sdk-version 23 --v1-signing-enabled=true --v2-signing-enabled=true --v3-signing-enabled=true \
    --out "$APK" out/aligned.apk
  "$BT/apksigner" verify --print-certs "$APK" | head -3
else
  echo "no keystore in the environment: the same APK, unsigned"
  cp out/aligned.apk "$APK"
fi
ls -l "$APK"
sha256sum "$APK" | tee dist/SHA256SUMS
