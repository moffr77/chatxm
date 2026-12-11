#!/bin/bash
# Chat Xm — APK build (no Gradle, no Android Studio: aapt2 + javac + d8 + zipalign + apksigner)
set -e
SDK=/tmp/sdk
BT=$SDK/bt/android-14
PLAT=$SDK/p34/android-34-ext12/android.jar
PROJ=$HOME/chatxm
OUT=$PROJ/out
KS=$PROJ/chatxm.keystore
# signing keystore password comes from your environment; never commit it
KSPASS=${CHATXM_KS_PASS:?set CHATXM_KS_PASS to the local keystore password}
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
java -jar /tmp/ecj.jar -source 8 -target 8 -encoding UTF-8 -nowarn -proceedOnError \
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
"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

echo "[6/6] sign"
if [ ! -f "$KS" ]; then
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
"$BT/apksigner" verify --print-certs "$PROJ/ChatXm-$VN.apk" | head -5
