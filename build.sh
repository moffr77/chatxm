#!/bin/bash
# Chat Xm — APK build (no Gradle, no Android Studio: aapt2 + ecj + d8 + zipalign + apksigner)
set -e
BT=/tmp/sdk_bt/android-14
PLAT=/tmp/sdk_plat/android-34-ext12/android.jar
ECJ=/tmp/ecj.jar
PROJ=$(cd "$(dirname "$0")" && pwd)
OUT=$PROJ/out
KS=$PROJ/chatxm.keystore
KSPASS=${CHATXM_KS_PASS:?set CHATXM_KS_PASS}
VN=$(grep -o 'versionName="[^"]*"' "$PROJ/AndroidManifest.xml" | head -1 | cut -d'"' -f2)

cd "$PROJ"
rm -rf "$OUT" gen
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

echo "[1/6] aapt2 compile"
"$BT/aapt2" compile --dir res -o "$OUT/res.zip"

echo "[2/6] aapt2 link"
"$BT/aapt2" link \
  -o "$OUT/base.apk" \
  -I "$PLAT" \
  --manifest AndroidManifest.xml \
  -R "$OUT/res.zip" \
  --java "$OUT/gen" \
  --auto-add-overlay \
  --min-sdk-version 23 --target-sdk-version 34

echo "[3/6] javac"
find src "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
java -jar "$ECJ" -source 8 -target 8 -encoding UTF-8 -nowarn \
  -classpath "$PLAT" -d "$OUT/classes" @"$OUT/sources.txt" 2>&1 | tail -20

echo "[4/6] d8"
(cd "$OUT/classes" && zip -q -r ../classes.jar .)
"$BT/d8" --lib "$PLAT" --min-api 23 --release --output "$OUT/dex" "$OUT/classes.jar"

echo "[5/6] package"
cp "$OUT/base.apk" "$OUT/unsigned.apk"
cd "$OUT"
zip -q -j unsigned.apk dex/classes.dex
cd "$PROJ"
zip -q -r "$OUT/unsigned.apk" assets
[ -d lib ] && zip -q -r "$OUT/unsigned.apk" lib
"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

echo "[6/6] sign"
# A missing keystore is a hard stop: generating a new one silently changes the app's
# signature, and every installed copy then needs a full uninstall to update.
if [ ! -f "$KS" ]; then
  echo "!! $KS is missing."
  echo "   The release keystore is in Drive: chatxm-release.keystore"
  echo "   (id 1PiUHW--Ds3OjNjJOsMu4ooRP-9v5-dur). Put it here as chatxm.keystore and rerun."
  echo "   For a throwaway test build only: CHATXM_NEW_KS=1 bash build.sh"
  if [ "${CHATXM_NEW_KS:-0}" != "1" ]; then exit 1; fi
  keytool -genkeypair -keystore "$KS" -alias chatxm -keyalg RSA -keysize 2048 \
    -validity 10000 -storepass "$KSPASS" -keypass "$KSPASS" \
    -dname "CN=Chat Xm, O=Chat Xm, C=EG" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KS" --ks-key-alias chatxm \
  --ks-pass "pass:$KSPASS" --key-pass "pass:$KSPASS" \
  --v1-signing-enabled true --v2-signing-enabled true \
  --out "$PROJ/ChatXm-$VN.apk" "$OUT/aligned.apk"

echo "--- done"
ls -la "$PROJ/ChatXm-$VN.apk"
"$BT/apksigner" verify --print-certs "$PROJ/ChatXm-$VN.apk" | head -3
