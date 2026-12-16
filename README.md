# CHAT XM — Android AI assistant (Arabic)

> **Version 1.14 (16 Dec 2026).** The full source of the current app is in
> [`chatxm-1.14-source.zip`](https://github.com/moffr77/chatxm/releases/download/v1.14/chatxm-1.14-source.zip)
> and the signed APK is the `ChatXm-1.14.apk` asset on the
> [v1.14 release](https://github.com/moffr77/chatxm/releases/tag/v1.14).
> The files committed in this repository are the older 1.10 tree; the zip is the
> authoritative source for 1.14 (conversation groups and pinning, per-chat drafts,
> chat backup/restore, Word/Excel/PowerPoint reading, streaming speech partials,
> a rolling conversation memory and first-token timing).

CHAT XM is a small Android AI assistant built as a WebView app: the UI and most logic are
HTML/CSS/JS assets, with a thin Java shell for speech, TTS, file picking, sharing and
saving images. It is Arabic-first (RTL, Egyptian dialect) and free to run: no account,
no card, no API key inside the app.

## What it does

| Feature | How it works |
| --- | --- |
| Chat in Arabic or any language | Streams from the app's own free Cloudflare Worker (`/v1/chat/completions`), which fans out to Gemini → Groq → OpenRouter → Workers AI |
| Web search with sources | The Worker searches Bing News → Bing web → Wikipedia and answers with a mandatory "المصادر" list of real publisher links |
| Image generation | `image.pollinations.ai` (anonymous tier, no key) |
| Read images (vision) | Image messages go to a vision-capable model through the Worker |
| Read PDF | pdf.js bundled in `assets/www/vendor` |
| Read Word / PowerPoint / Excel | JSZip + XML text extraction; a `.doc` file that is really DOCX, RTF or plain text is detected and read instead of being refused |
| Files | Staged progress (reading with a real percentage → extracting → summarising) |
| Voice input | Android `SpeechRecognizer`; if the device has no recognizer, the app says so in Arabic and offers to open voice settings |
| Read replies aloud | Android `TextToSpeech` (Arabic); if the device has no Arabic voice, the app says so and offers to open TTS settings |
| Share / save generated images | `ACTION_SEND` chooser through the app's own `FileShareProvider` (cache-only, read-only, per-URI grant) |
| History, saved replies, files | localStorage / app storage |

Everything the user sees is in Arabic. System errors and raw exceptions are never shown:
failures become a short Arabic line.

## What's new in 1.10

* Conversations are ordered by their newest message, so the one just used is at the top.
* Searching the chat list shows the sentence that matched, not just the last message.
* The mic shows a listening state: the button turns red and reads "بسمعك", and the composer
  says "بسمعك… اتكلم" until the recogniser returns.

## Free limits (as of 10 Dec 2026)

* Pollinations anonymous image: **1 image / 45 s per IP**.
* The Worker is on the Cloudflare free plan: **100k requests/day**, and it self-limits to
  **40 requests/minute per IP**.
* Workers AI (last-resort text provider) has a daily neuron quota that resets at 00:00 UTC.
* When a limit is hit the app explains it in Arabic and suggests waiting. Nothing is charged:
  there is no billing path anywhere in the stack.

## Build

No Gradle, no Android Studio. Requires `aapt2`, `d8`, `apksigner`, `zipalign` (Android
build-tools), a JDK, and `android.jar`:

```
CHATXM_KS_PASS=<keystore password> bash build.sh     # produces ChatXm-1.2.apk
```

`build.sh` compiles resources with aapt2, links the manifest, compiles Java with the Eclipse
compiler (`ecj`), dexes with d8, adds the web assets, aligns and signs. The keystore is
created on first run and is **not** part of this repository; its password comes from the
environment.

## Layout

```
AndroidManifest.xml
src/com/chatxm/app/MainActivity.java     WebView shell, speech, TTS, bridge, file picker
src/com/chatxm/app/FileShareProvider.java  ContentProvider used to hand images to other apps
res/                                     adaptive + legacy launcher icons, theme, xml/file_paths.xml
assets/www/index.html                    splash + the single chat screen + sheets
assets/www/styles.css                    dark (default) and light theme, RTL
assets/www/app.js                        providers, chat, search, files, images, voice, storage
assets/www/vendor/                       pdf.js, JSZip
test/                                    headless-Chrome harness for the UI states
```

## Notes

* One screen: the conversation. Conversations, saved replies, files, settings and about are
  bottom sheets, not tabs.
* The default server URL is the app's own free Worker. It can be changed in Settings to any
  OpenAI-compatible base URL. Provider keys live only as Worker secrets; the app never holds
  one.
* No analytics, no tracking, no accounts. Conversations stay on the device.

## The optional server (`server/worker.js`)

A Cloudflare Worker that keeps provider keys server-side and exposes an OpenAI-compatible
`POST /v1/chat/completions` (plus `/health` and `/v1/models`). It tries Gemini (vision for
image messages) → Groq → OpenRouter → Workers AI, and adds a search step with sources for
news-style questions. Keys come from Worker secrets (`GEMINI_KEY`, `GROQ_KEY`,
`OPENROUTER_KEY`); the Workers AI binding is `AI`. Deploy it on the free plan and paste its
URL into Settings if you want to run your own.
