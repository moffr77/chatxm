# Chat Xm — project notes

Free Arabic chat app for Android (WebView UI + a small Java bridge). No accounts, no keys in the
app or in this repo: every provider key lives in Cloudflare secrets on the worker side.

## Current state (18 Dec 2026)

- **Working tree is `1.22` (versionCode 23) — not published yet: it is not signed.**
  See "Signing" below: the keystore password is only in the vault, and an agent session that
  cannot read it cannot produce a signed APK. Everything else for the release is ready.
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

## What changed in 1.23 (18 Dec 2026)

**Smarter**
- New persona prompt: Egyptian, answers in his own language and dialect, answer first, no apologies,
  never calls itself "an AI assistant", never invents numbers or sources.
- Understands how he writes: typos, no diacritics, no punctuation, 3 questions in one line (answers
  all of them in order), and incomplete follow-ups ("والفرق؟") that lean on the previous message.
- **Tier routing**: `questionScore()` scores length, code, maths, depth cues and multiple questions;
  `pickTier()` sends simple asks to `xm-oss`, medium to `xm-smart`, hard ones to `xm-pro`. New chats
  default to «تلقائي»; picking a tier by hand still wins. The worker maps the tier to a different
  provider chain (`xm-pro` starts at Gemini), so this is both a quality and a quota decision.
- Wider live-search cues (prices, dates, releases, "who is"), sources still required in the answer.
- One quiet repair pass when an answer stops inside an open code block.

**Memory**
- Three layers: last N messages, a rolling summary (already there), and a **facts store** (`xm.facts`):
  when he says something durable about himself the app extracts `{k,v}` pairs with a cheap call and
  injects them into every new conversation. Visible and deletable in «ذاكرة المساعد».
- **Answer cache** (`xm.cache`, 7 days, 60 entries) for repeated timeless questions — the free quota
  goes further and repeats come back instantly. Live/time-sensitive questions are never cached.

**Look**
- Black & gold: deep black canvas, gold accent, glass header and sheets, gold send button, gold brand
  mark (CSS hue filter — the launcher icon is still his purple one).
- Answers sit on glass cards; his messages on a gold gradient; markdown now renders **tables**, light
  **maths** (`$x^2$`, `\frac{a}{b}`) and every code block carries its own copy button.
- A soft 8ms vibration when a message leaves (WebView `navigator.vibrate`).

## What changed in 1.22 (quality pass, 18 Dec 2026)

Tested headlessly as a user would use it (first message, reply, error, offline, long message,
copy, new chat, files, images, search, backup), then fixed:

- **An answer can no longer land in the wrong conversation.** The chat is captured when the
  message is sent; if he switches or starts a new chat while the answer is streaming, the answer
  is saved in its own thread, that thread gets an unread dot in المحادثات, and a toast offers
  «افتح». Before, the answer was appended to whatever chat was open when it arrived.
- **Arabic PDFs are readable.** Chrome's PDF writer (and many Arabic PDFs) store Arabic as
  positioned letter shapes; the extractor used to hand the model `ﻲ ﺒ ﻳ ﺮ ﺠ ﺗ` instead of
  `تجريبي`. Lines built from shapes are now put back in logical order and normalised (NFKC),
  line by line. Latin PDFs are unchanged.
- **Enter makes a new line on a phone keyboard** (it sent the message and could not be undone);
  on a hardware keyboard Enter still sends, Ctrl/Cmd+Enter always sends.
- **Copy tells the truth.** If neither the Android bridge nor the clipboard answers, the app says
  so instead of «اتنسخ»; the copy button confirms itself.
- **A file summary no longer waits on a web search.** Text longer than 400 chars (or a file
  summary) skips live search, and a search that is only a freshness cue is capped at 6.5s.
- **Storage failures are no longer silent.** A full device shows one Arabic warning instead of
  losing saves quietly; attached images are downscaled to 1024px / q0.74 to slow that down.
- **Settings switches show the saved state** (they were always drawn off).
- **The local model cannot be picked before it is downloaded**, and the model pill shows what
  actually answers instead of claiming «محلي».
- **«جرّب تاني» under an error actually retries.** A local variable called `save` inside the
  bubble builder shadowed the storage function, so the retry handler threw before it resent
  anything (the button had been dead). Renamed; it now resends the question.
- **Errors look like notices** (tinted, with a warning icon) and no longer print raw HTTP codes.
- **Long messages fold** behind «اعرض الرسالة كاملة» instead of swallowing the screen.
- **Fewer buttons under a message:** نسخ · اسمع · المزيد (the rest live in a small sheet), same
  for his own messages (نسخ · المزيد).
- Numbers are written in Arabic-Indic digits everywhere; relative times use correct Arabic
  plurals («من ٣ دقايق»); the toast is a themed pill instead of a white slab; the header buttons
  keep an edge on the light theme.
- **No failed requests on load:** the preview `<img>` always carries a valid 1×1 `src` (an
  empty `src` reads as a failed load), and the page declares `img/logo.png` as its icon so the
  WebView no longer asks for a missing `/favicon.ico`.
- Removed dead code that referenced screens and elements that no longer exist (the old feature
  grid, the old image sheet, `renderModelSheet`).

## What changed in 1.21

- Free text fallback hardened: if the free service rejects its own default model alias (HTTP 400),
  the app retries once on the plain `openai` alias instead of showing an error, and on 402/429 it
  parks that service for 5 minutes so the main service is used without a wasted round trip.
- Nothing visible changed on any screen.

## What changed in 1.30

- Splash no longer blocks: the app is interactive in ~150 ms, so the brand beat was cut from
  1100 ms to 620 ms, and a tap on the splash enters the chat immediately (measured: chat active
  at 814 ms cold, 221 ms with a tap, was 1284 ms).
- `__bold__` renders as bold, matching the `_italic_` support.
- Numbers the user reads are Latin 0-9 with a comma for thousands (`toAr` formats instead of
  converting to Arabic-Indic), and `cleanText` converts any Arabic-Indic digit a model returns.
  `test/digits.js` reads `document.body.innerText` on the chat plus every sheet and fails on any
  character in `[\u0660-\u0669]`.
- Round of measurements on this build: cold start 148 ms to `load`, 400-message chat renders in
  84 ms (7087 nodes), 80-message window on every conversation, sheets open in ~15 ms, 60 sends in
  a row leave the heap flat at 10 MB with no console errors, and the dead-button sweep over all
  eight screens finds nothing.

## What changed in 1.31 (19 Dec 2026)

**Pictures from Arabic, including Arabic words on the picture**
- An Arabic request now reaches the worker, is expanded into an English image prompt, and
  comes back as a real picture. Measured live: «ارسم قطة بتاكل بيتزا» → 768×768 JPEG, 96 KB,
  14 s (`test/imglive.js`).
- When the request asks for words («مكتوب عليه "رمضان كريم"»), the picture is made without
  any writing and the app draws the words itself with the bundled Plex Arabic font on a soft
  dark band: shaped, right to left, wrapped to the width. Live: 768×768, 12 s, caption
  «الصورة جاهزة، وكتبت عليها: «رمضان كريم»». Checked by pixel count on a plain test image
  (2111 white pixels in the bottom band, `test/textimg.js`) and by eye on the live picture.
- The free image provider allows one picture every 45 seconds per network and answers 402
  with the wait in the body. The app now waits that out once, counting down in the
  placeholder, instead of reporting a failure (`test/imgwait.js`).

**Retry that never duplicates the message**
- A break in the middle of a stream used to end at «الرد اتقطع هنا». Now the half-written
  bubble is wiped and the request is retried once, so the answer lands whole and the same
  words never appear twice (`test/midstream.js`: 4 provider calls, 1 user message, 1 answer,
  0 leftovers).
- A network failure now says «مفيش اتصال بالإنترنت» instead of «الخدمة واقعة», and when the
  connection returns the app answers the question already in the chat instead of posting it
  again (`test/online.js`: one user message before and after the reconnect).

**Streaming**
- First words on screen 585 ms after send, 232 characters complete at 663 ms (live, real
  worker). The client paints every chunk it receives (`test/streamtime.js`: 17 chunks → 18
  DOM updates). Early formatting refreshes at 60 ms until the answer passes 400 characters,
  then at 110 ms.

**Dark mode**
- Swept every screen at 390×844 and 800×360 in dark: page background rgb(6,6,10) (relative
  luminance 0.002), AI bubble rgb(15,15,19), body text contrast 18.6:1, bubbles 17.0:1,
  composer 17.5:1, list rows 16.3:1 (`test/dark.js`, screenshots in `/tmp/dark`).

## What changed in 1.32 (21 Dec 2026)

- A picture with Arabic words on it now gets a picture that fits the words. Before, the words
  were cut out of the request and the model only saw «بوستر», so «بوستر مكتوب عليه "رمضان كريم"»
  came back as a mountain. Now the app asks the model for an English prompt for the scene the
  words suggest (and still forbids any writing in the picture), then draws the Arabic words
  itself. Live: a crescent moon over a warm horizon with «رمضان كريم» written on it, 768×768,
  20 s including the extra prompt call (`test/imglive.js`).
- The rest of 1.31 is unchanged.

## What changed in 1.33 (21 Dec 2026)

- The words the user asks for are no longer cut short. A long line («كل عام وأنت بخير يا محمد
  وعقبال سنين كتير») used to lose its last word to an 8-word cap; now up to 14 words stay, and
  when the sentence needs more room the writing shrinks to fit three lines instead of being
  truncated (`test/textimg2.js`, checked on a 512×768 and a 768×768 picture).
- A quoted line longer than 60 characters used to be dropped by the extraction regex and the
  first letter of the next fallback could be eaten («أحمد» → «حمد»); both fixed.
- The rest of 1.32 is unchanged.

## What changed in 1.34 (21 Dec 2026)

- No more raw links inside an answer. The model used to paste Google News redirect URLs into
  the reply (`[المصري اليوم](https://news.google.com/rss/articles/…)`); the app now removes
  links from the answer body (code blocks are left alone) and shows them itself.
- A small «المصادر» block under the answer with the top three tappable links. It appears even
  when the search lands late, so the answer never waits for it.
- Search budgets cut from 13 s to 6 s (3.5 s for an ordinary question): measured `/v1/search`
  takes 14.1–17.4 s, so the old budget only ever produced a long wait and an empty note.
- Measured before the change: a live question («سعر الدولار النهاردة») reached first paint at
  17.7–25.5 s and carried 84 Latin characters of URLs. After: no URLs in the body and a
  three-link sources block (`test/srcstest.js`). The remaining slowness is the worker's own
  retrieval path (0.36 s for a plain question, 22.9 s for a live one, content delivered in a
  single SSE chunk), not the app.

## What changed in 1.35 (21 Dec 2026)

- The live-search note now travels inside the user's question instead of a separate system
  message. Measured against a preview build of the worker: with a system note the service
  answers in one lump (3 SSE events, content at 16–22 s); with the same facts in the user
  message it streams 662 events and finishes in 3.24 s with the price in the answer.
- The note also tells the model that a number which is not written in the sources must be
  reported as «مش لاقي رقم مؤكد» — guessing or deriving a price is forbidden.
- End to end in the app against that preview: search 2.15 s, whole answer 14.3 s (was 21–25 s
  on the production worker).

## What changed in 1.37 (21 Dec 2026)

- The three composer buttons (attach, image, mic) were 34×34 px — the only controls in the app
  under the 40 px the rest of the UI keeps. They are 40×40 now with a 48 px tap area, and 38 px
  on narrow phones. A sweep of every button, link and search field on the chat screen and the
  menu/chats/settings/about sheets at 390×844 and 360×640 now finds nothing under 40 px
  (`test/taps.js`).
- On screens narrower than 380 px the send button keeps only its arrow, so the text field does
  not get squeezed: at 360×640 the composer stays one row 60 px tall and the field keeps 144 px
  (it was 84 px and the row wrapped to 82 px).
- 1.36 was never released; its search-budget change is not part of this build.

## What changed in 1.38 (22 Dec 2026)

- New setting: text size for messages — صغير / عادي / كبير (14 / 16 / 18 px). It sits in
  الإعدادات under «حجم خط الرسايل», saves with the other settings and survives a restart
  (`test/fontsize.js`: 16 → 14 → 18 → 16 px, the value is stored and re-applied after reload).
- The segmented buttons grew from 34 to 40 px so the new row keeps the same touch size as the
  rest of the app; a sweep of the chat screen and the sheets at 390×844 and 360×640 now finds
  nothing under 40 px.

## Signing — important

**1.22 is signed with a new key. This is the key from here on.**

| version | certificate SHA-256 | usable? |
| --- | --- | --- |
| 1.13 | `9130dfef…7eae2ce4` | no — key lost |
| 1.21 | `87133187…b5690725` | no — key file in Drive, password only in the vault (write-only for agents) |
| **1.22+** | `f7f99835db370f999dfc3d38cbb841fd35bcf3f03f706db4f0f5404b58efc9fd` | **yes** |

Where the 1.22 key lives (Drive, folder `0APMocdiqsVEPUk9PVA`):

- `chatxm-release-v1.22.keystore` — PKCS12, alias `chatxm`, RSA 2048, 10000 days
  (file id `18V-aOAhhCsO3VV7e75O3zKRT4xDHlLyr`)
- `chatxm-keystore-README.txt` — the password and the build command
  (file id `1VsDka5S3C4OMsh7z2Yg1vzoHZiM4aN3B`)

The password is also in the vault as "chatxm keystore (v1.22+, PKCS12)", but the vault is
write-only for agents, so **the Drive note is the copy a build reads**. The older vault entry
"chatxm keystore" is stale (it belongs to the lost 1.21 key). Do not put either file in the repo.

Consequences for the phone:

- 1.22 cannot be installed over 1.13 or over 1.21 — Android refuses a signature mismatch. The old
  app has to be uninstalled first.
- 1.13 has no chat export, so uninstalling it loses the chats inside it. From 1.22 on, export
  (الإعدادات → احفظ نسخة) and restore (رجّع نسخة) both work, so this cannot happen again.
- `build.sh` stops instead of generating a new keystore when `chatxm.keystore` is missing
  (`CHATXM_NEW_KS=1` overrides for a throwaway build).

## Open items

- The local-model download has never been run on a real device (no emulator available here): the
  algorithm was verified separately against a real redirecting URL, but the on-device path is
  untested.
- `/v1/search` returns headlines and links only; the snippets are generic, so the model cannot quote
  numbers from them — it answers from the titles and points at the sources.
- Repo publishing is manual through the GitHub web UI (no token is available to the agent), so each
  release is a short browser session followed by the `sync source` workflow. The workflow now
  authenticates its release lookup (the anonymous call hit GitHub's rate limit) and refuses to take
  `.github/*` out of the source zip, because the Actions token may not push workflow files.

## Testing

The UI is tested headlessly with Chrome (`test/*.js`, puppeteer-core, the Android bridge mocked):
smoke, chat ordering, multi-image, PDF/DOCX/XLSX/PPTX/TXT reading, web search, in-thread search,
long-thread context, TTS, dead-button audit, offline behaviour, and performance with 40 chats.
Run one with `node test/<name>.js` from `test/`.

## What changed in 1.39
- بحث داخل المحادثة: من القائمة → «ابحث في المحادثة». شريط بحث فوق الرسايل، يعدّ النتايج ويعرضها كـ«2/1»، وأسهم للتنقل بينها، وزر إغلاق. الرسالة اللي عليها الدور بتتحدد بإطار دهبي والتانية بإطار أزرق، والشاشة بتتحرك لها لوحدها.
- البحث بيتجاهل التشكيل والفروق بين أ/إ/آ وى/ي وة/ه، فكلمة «الدولار» بتلاقي «الدّولار» كمان.

## What changed in 1.40
- تصدير المحادثة من القائمة: نص (.txt) أو PDF (بيتولد على الجهاز بـPdfDocument، عربي متشكّل صح) أو مشاركة النص. الملفات بتروح «التنزيلات/ChatXm».
- تثبيت رسالة: من «المزيد» → «ثبّت الرسالة فوق»، وشريط مثبّتات تحت الهيدر بيفتح الرسالة على طول.
- البحث بقى يشتغل في كل المحادثات: زر «في المحادثة / كل المحادثات»، والنتايج بتظهر كقائمة بالعنوان والمقتطف، والضغط بيفتح المحادثة على الرسالة.
- إعداد «حجم فقاعات الرسايل» (صغير/عادي/كبير).
- «شكل التطبيق»: نهاري / ليلي / تلقائي (بيتبع إعداد الجهاز وبيتغير لوحده).
- ضغط مطوّل على أي رسالة بينسخها.

## What changed in 1.41
- «صورة المحادثة» في شيت التصدير: بترسم المحادثة كلها على canvas (عربي RTL) وتطلع صورة طويلة تشاركها أو تحفظها — من غير أي مكتبة خارجية.
- أرشفة المحادثات: من قائمة المحادثة → «أرشف المحادثة»، وزر «المؤرشفة (n)» في شيت المحادثات بيعرضها ويرجّعك.
- المسودة بتتحفظ لوحدها كل نص ثانية، وبترجع لو قفلت التطبيق وفتحته تاني.
- زرار «إعادة توليد» و«أكمل» تحت آخر رد.
- الاتصال بالسيرفر بيفتح بدري (وقت السبلاش)، وفيه إعادة محاولة واحدة صامتة لو أول محاولة فشلت من الشبكة.
