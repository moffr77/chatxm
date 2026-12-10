# Chat Xm — Android AI assistant (Arabic)

Chat Xm is a lightweight Android AI assistant built as a WebView app: the whole UI and
logic are HTML/CSS/JS assets, with a small Java shell for speech, TTS, file picking and
saving images.

Everything the app uses is free. There is no paid plan, no card, and no API key inside
the app.

## What works without any account or key

| Feature | How |
| --- | --- |
| Chat (Arabic / any language) | Pollinations Classic API, `POST https://text.pollinations.ai/openai` (anonymous tier) |
| Image generation | `https://image.pollinations.ai/prompt/{prompt}` (anonymous tier) |
| Read PDF files | pdf.js bundled in `assets/www/vendor` |
| Read Word / PowerPoint / Excel | JSZip + XML text extraction |
| Voice input | Android `SpeechRecognizer` (on-device Google speech service, free) |
| Read replies aloud | Android `TextToSpeech` (Arabic) |
| Translate / summarize / study / code / ideas | prompt presets |
| History, favorites, saved files | localStorage |

## Free limits (verified 10 Dec 2026)

* Pollinations anonymous text: **1 reply / 45 s per IP**, prompt capped near 16,000 chars.
* Pollinations anonymous image: **1 image / 45 s per IP**.
* The app shows a clear Arabic message when a limit is hit. Nothing is charged, ever:
  the anonymous tier has no billing path.

## Optional: a Chat Xm server (higher limits, vision, more models)

Settings → "سيرفر Chat Xm" accepts any OpenAI-compatible base URL, e.g. a free
Cloudflare Worker that keeps provider keys server-side. The app then calls
`POST {server}/v1/chat/completions` with `{model, messages, stream}` and expects
OpenAI-style JSON / SSE. Keys never live in the app.

## Build

No Gradle, no Android Studio. Requires `aapt2`, `d8`, `apksigner`, `zipalign`
(Android build-tools), a JDK for `java`, and `android.jar`:

```
bash build.sh     # produces ChatXm-1.0.apk
```

`build.sh` compiles resources with aapt2, links the manifest, compiles Java with the
Eclipse compiler (`ecj`), dexes with d8, zips assets, aligns and signs with a local
keystore that `build.sh` creates on first run (the keystore is not part of the source).

## Layout

```
AndroidManifest.xml
src/com/chatxm/app/MainActivity.java    WebView shell, speech, TTS, bridge, file picker
res/                                    icons, strings, theme
assets/www/index.html                   screens: splash, home, chat, files, favorites, more
assets/www/styles.css                   dark gold/purple theme, RTL
assets/www/app.js                       providers, chat, files, images, voice, storage
assets/www/vendor/                      pdf.js, JSZip
test/run.js                             headless-Chrome test harness (renders + live API checks)
```

## Notes

* The app is Arabic-first (RTL) with a dark gold/violet theme.
* No analytics, no tracking, no accounts. Conversations stay on the device.
* The "Chat Xm Vision / Pro / Open" models appear in the model sheet but need the
  optional server; without it they are shown as "يحتاج سيرفر".

## Optional server (`server/worker.js`)

A Cloudflare Worker that keeps provider keys server-side and exposes an
OpenAI-compatible `POST /v1/chat/completions` (plus `/health` and `/v1/models`).
It tries Gemini (vision for image messages) -> Groq -> OpenRouter -> Workers AI.
Keys come from Worker secrets (`GEMINI_KEY`, `GROQ_KEY`, `OPENROUTER_KEY`); the
Workers AI binding is `AI`. Deploy it on the free plan and paste its URL into the
app's Settings. No key is ever stored in this repository or in the app.
