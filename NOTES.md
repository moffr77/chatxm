# Chat Xm — project notes

Free Arabic chat app for Android (WebView UI + a small Java bridge). No accounts, no keys in the
app or in this repo: every provider key lives in Cloudflare secrets on the worker side.

## Current state (17 Dec 2026)

- **Latest published release: `v1.21`** — https://github.com/moffr77/chatxm/releases/tag/v1.21
  - `ChatXm-1.21.apk` — 12,951,924 bytes, `versionCode 22`, `versionName 1.21`, package `com.chatxm.app`
  - `chatxm-1.21-source.zip` — the exact tree this APK was built from
- Source on `main` is this same tree (the `sync source` workflow unzips the newest release's source
  zip at the repo root and commits it).
- Worker: `https://chatxm-ai.moffr77.workers.dev` (`server/worker.js`). Free providers only; the app
  talks to it at `/v1/chat/completions` and `/v1/search`. Keys are Cloudflare secrets (`GROQ_KEY`,
  `OPENROUTER_KEY`, `MISTRAL_KEY`, …) — never in this repo.
- Local model (llama.cpp / llama-server on `127.0.0.1:8123`) is wired in the app and downloads its
  model on demand; the download path is written but has never been exercised on a real device.

## How to build

No Gradle, no Android Studio. JDK + Android build-tools only:

```bash
CHATXM_KS_PASS=... bash build.sh        # -> ChatXm-<version>.apk (signed, zipaligned)
```

`build.sh` uses `aapt2` (compile + link against `android.jar`), `ecj` (Java), `d8` (dex),
`zipalign`, then `apksigner` with `chatxm.keystore`. The keystore and its password are **not** in
this repo — they live in the vault ("chatxm keystore") and in Drive.

Bump `android:versionCode` / `android:versionName` in `AndroidManifest.xml` before a release.

## What changed in 1.21

- Free text fallback hardened: if the free service rejects its own default model alias (HTTP 400),
  the app retries once on the plain `openai` alias instead of showing an error, and on 402/429 it
  parks that service for 5 minutes so the main service is used without a wasted round trip.
- Nothing visible changed on any screen.

## Signing — important

`v1.21` is signed with the current key, SHA-256
`87133187f20b5d6948400d1fde80f17fcbb62b4f600c5a74b3836452b5690725`.

`v1.13` (the build on the user's phone) was signed with a **different** key, SHA-256
`9130dfef45ba60733d27e5e23007c6a71c2260e93f20dc40e4dbea527eae2ce4`.

Consequences:

- 1.21 **cannot** be installed over 1.13 (Android refuses a signature mismatch). The old app must be
  uninstalled first, which wipes its chats.
- 1.13 has **no chat export/import** (that arrived in 1.14), so chats on a 1.13 install cannot be
  saved before uninstalling. Anyone staying on 1.13 keeps their chats but gets no updates.

## Open items

- Source on `main` was left at 1.20 for a while (the first sync after publishing 1.21 ran before
  GitHub's `/releases/latest` cache caught up and failed); it is being brought to 1.21.
- The local-model download has never been run on a real device (no emulator available here): the
  algorithm was verified separately against a real redirecting URL, but the on-device path is
  untested.
- `/v1/search` returns headlines and links only; the snippets are generic, so the model cannot quote
  numbers from them — it answers from the titles and points at the sources.
- Repo publishing is manual through the GitHub web UI (no token is available to the agent), so each
  release is a short browser session followed by the `sync source` workflow.

## Testing

The UI is tested headlessly with Chrome (`test/*.js`, puppeteer-core, the Android bridge mocked):
smoke, chat ordering, multi-image, PDF/DOCX/XLSX/PPTX/TXT reading, web search, in-thread search,
long-thread context, TTS, dead-button audit, offline behaviour, and performance with 40 chats.
Run one with `node test/<name>.js` from `test/`.
