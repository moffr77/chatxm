const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const APP = 'file://' + process.env.HOME + '/chatxm/assets/www/index.html';
const SHOTS = '/tmp/shots';
fs.mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: [
      '--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars',
      '--allow-file-access-from-files', '--force-device-scale-factor=2',
      '--font-render-hinting=none', '--lang=ar-EG'
    ]
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('pageerror: ' + String(e).slice(0, 300)));
  page.on('requestfailed', r => errors.push('reqfail: ' + r.url().slice(0, 90) + ' ' + (r.failure() || {}).errorText));

  const out = {};
  await page.goto(APP, { waitUntil: 'load' });
  await sleep(600);
  await page.screenshot({ path: SHOTS + '/01-splash.png' });

  await sleep(1200);
  out.screen = await page.evaluate(() => document.querySelector('.screen.active').id);
  await page.screenshot({ path: SHOTS + '/02-home.png' });

  // feature cards + nav present?
  out.featureCount = await page.evaluate(() => document.querySelectorAll('#feature-grid .fcard').length);
  out.tabCount = await page.evaluate(() => document.querySelectorAll('.tab').length);

  // markdown sanity
  out.md = await page.evaluate(() => window.__xm.md('**عريض** و `كود`\n- نقطة\n```js\nlet a=1;\n```'));

  // ---- chat screen ----
  await page.evaluate(() => window.__xm.route('chat'));
  await sleep(350);
  await page.screenshot({ path: SHOTS + '/03-chat-empty.png' });

  // ---- real message through the live free API ----
  const t0 = Date.now();
  await page.evaluate(() => window.__xm.send('اكتب جملة واحدة قصيرة عن القاهرة'));
  let ok = false;
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    const st = await page.evaluate(() => ({
      busy: document.querySelector('#btn-send').disabled,
      msgs: document.querySelectorAll('.msg.ai').length,
      last: (document.querySelectorAll('.msg.ai .bubble').length)
        ? document.querySelectorAll('.msg.ai .bubble')[document.querySelectorAll('.msg.ai .bubble').length - 1].innerText
        : ''
    }));
    if (!st.busy && st.msgs > 0) { out.chat = { secs: (Date.now() - t0) / 1000, text: st.last.slice(0, 400) }; ok = true; break; }
  }
  if (!ok) out.chat = { error: 'timeout waiting for reply' };
  await page.screenshot({ path: SHOTS + '/04-chat-reply.png' });

  // second immediate message -> should surface the free-limit message, not crash
  await page.evaluate(() => window.__xm.send('تاني'));
  for (let i = 0; i < 40; i++) {
    await sleep(1000);
    const st = await page.evaluate(() => ({
      busy: document.querySelector('#btn-send').disabled,
      last: (() => { const b = document.querySelectorAll('.msg.ai .bubble'); return b.length ? b[b.length-1].innerText.slice(0,200) : ''; })()
    }));
    if (!st.busy) { out.second = st.last; break; }
  }
  if (out.second === undefined) out.second = 'still busy';

  // ---- files ----
  await page.evaluate(() => window.__xm.route('files'));
  await sleep(300);
  await page.screenshot({ path: SHOTS + '/05-files.png' });

  // PDF extraction (real pdf.js on a real PDF)
  const pdfB64 = fs.readFileSync('/tmp/sample.pdf').toString('base64');
  out.pdf = await page.evaluate(async (b64) => {
    const bin = atob(b64); const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const f = new File([arr], 'dummy.pdf', { type: 'application/pdf' });
    try {
      const r = await window.__xm.extractText(f);
      return { kind: r.kind, chars: (r.text || '').length, head: (r.text || '').slice(0, 120) };
    } catch (e) { return { error: String(e && e.message || e) }; }
  }, pdfB64);

  // DOCX extraction: build a minimal docx in-page with JSZip, then extract
  out.docx = await page.evaluate(async () => {
    const zip = new JSZip();
    zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types/>');
    zip.file('word/document.xml', '<?xml version="1.0"?><w:document><w:body><w:p><w:r><w:t>مرحبا بكم في Chat Xm</w:t></w:r></w:p><w:p><w:r><w:t>Second paragraph here</w:t></w:r></w:p></w:body></w:document>');
    const blob = await zip.generateAsync({ type: 'blob' });
    const f = new File([blob], 'test.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    try {
      const r = await window.__xm.extractText(f);
      return { kind: r.kind, chars: (r.text || '').length, head: (r.text || '').trim().slice(0, 80) };
    } catch (e) { return { error: String(e && e.message || e) }; }
  });

  // ---- favorites / more ----
  await page.evaluate(() => { window.__xm.route('fav'); });
  await sleep(250);
  await page.screenshot({ path: SHOTS + '/06-fav.png' });

  await page.evaluate(() => window.__xm.route('more'));
  await sleep(300);
  await page.screenshot({ path: SHOTS + '/07-more.png' });

  // model sheet
  await page.evaluate(() => { window.__xm.route('chat'); window.__xm.renderModelSheet(); window.__xm.openSheet('model-sheet'); });
  await sleep(350);
  await page.screenshot({ path: SHOTS + '/08-models.png' });
  out.modelRows = await page.evaluate(() => document.querySelectorAll('#model-list .mrow').length);
  await page.evaluate(() => window.__xm.closeSheets());

  // image sheet
  await page.evaluate(() => { window.__xm.openSheet('img-sheet'); });
  await sleep(300);
  await page.screenshot({ path: SHOTS + '/09-imgsheet.png' });

  // ---- image generation (live, keyless) ----
  await page.evaluate(() => {
    document.querySelector('#img-prompt').value = 'قاهرة نيلية وقت الغروب، أسلوب سينمائي';
    window.__xm.genImage();
  });
  let imgOk = false;
  for (let i = 0; i < 70; i++) {
    await sleep(1000);
    const st = await page.evaluate(() => {
      const im = document.querySelector('#img-out img');
      return { has: !!im, w: im ? im.naturalWidth : 0, note: (document.querySelector('#img-out') || {}).innerText || '' };
    });
    if (st.has && st.w > 0) { out.img = { ok: true, w: st.w, secs: i + 1 }; imgOk = true; break; }
    if (/مشغولة|الحد/.test(st.note)) { out.img = { ok: false, note: st.note.slice(0, 120) }; break; }
  }
  if (!imgOk && !out.img) out.img = { ok: false, note: 'timeout' };
  await page.screenshot({ path: SHOTS + '/10-imagegen.png' });

  out.errors = errors.slice(0, 12);
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
