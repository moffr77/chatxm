const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = '/tmp/shots17'; fs.mkdirSync(S, { recursive: true });
const APP = 'file://' + process.env.HOME + '/chatxm/assets/www/index.html';
const shotB64 = fs.readFileSync('/downloads/image-9939f455.jpg').toString('base64');
const out = {};

(async () => {
  const b = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--allow-file-access-from-files', '--force-device-scale-factor=2', '--hide-scrollbars', '--lang=ar-EG']
  });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });
  await p.setViewport({ width: 412, height: 915, deviceScaleFactor: 2 });
  await p.goto(APP, { waitUntil: 'domcontentloaded' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'domcontentloaded' });
  await sleep(250);
  await p.screenshot({ path: S + '/00-splash.png' });
  await sleep(1100);
  out.theme0 = await p.evaluate(() => document.documentElement.getAttribute('data-theme'));
  await p.screenshot({ path: S + '/01-empty-dark.png' });

  // menu
  await p.click('#btn-menu'); await sleep(350);
  await p.screenshot({ path: S + '/02-menu-dark.png' });
  await p.evaluate(() => window.__xm.openSheet('settings')); await sleep(350);
  await p.screenshot({ path: S + '/03-settings-dark.png' });
  await p.evaluate(() => window.__xm.openSheet('about')); await sleep(350);
  await p.screenshot({ path: S + '/04-about-dark.png' });
  await p.evaluate(() => window.__xm.closeSheets()); await sleep(250);

  // plain question (dark) — measure first token + total
  const t0 = Date.now();
  await p.evaluate(() => window.__xm.send('اشرح لي الفرق بين الذكاء الاصطناعي والتعلم الآلي ببساطة'));
  let ttft = 0;
  for (let i = 0; i < 200; i++) {
    await sleep(120);
    const st = await p.evaluate(() => {
      const bs = document.querySelectorAll('.msg.ai .bubble');
      const last = bs[bs.length - 1];
      return last ? last.innerText.length : 0;
    });
    if (st > 8 && !ttft) ttft = Date.now() - t0;
    if (ttft && st > 8) {
      const busy = await p.evaluate(() => document.querySelector('#btn-send').disabled);
      if (!busy) break;
    }
  }
  out.plain = {
    ttft, total: Date.now() - t0,
    chars: await p.evaluate(() => { const bs = document.querySelectorAll('.msg.ai .bubble'); return bs[bs.length - 1].innerText.length; })
  };
  await sleep(300);
  await p.screenshot({ path: S + '/05-answer-dark.png' });

  // follow-up referring back
  await p.evaluate(() => window.__xm.send('وضحلي بمثال من الحياة اليومية'));
  for (let i = 0; i < 200; i++) { await sleep(200); if (!(await p.evaluate(() => document.querySelector('#btn-send').disabled))) break; }
  out.followup = await p.evaluate(() => { const bs = document.querySelectorAll('.msg.ai .bubble'); return bs[bs.length - 1].innerText.slice(0, 90); });
  await p.screenshot({ path: S + '/06-followup-dark.png' });

  // live search + sources
  await p.evaluate(() => window.__xm.send('ايه آخر أخبار الذكاء الاصطناعي النهاردة؟ وهات المصادر'));
  for (let i = 0; i < 300; i++) { await sleep(200); if (!(await p.evaluate(() => document.querySelector('#btn-send').disabled))) break; }
  out.search = await p.evaluate(() => { const bs = document.querySelectorAll('.msg.ai .bubble'); return bs[bs.length - 1].innerText.slice(0, 160); });
  await p.screenshot({ path: S + '/07-search-dark.png' });

  // image generation from the composer
  await p.click('#btn-newchat'); await sleep(300);
  await p.click('#btn-img'); await sleep(250);
  await p.screenshot({ path: S + '/08-imgmode-dark.png' });
  await p.type('#input', 'قطة شيرازي قاعدة على شباك في القاهرة وقت الغروب', { delay: 4 });
  const ti = Date.now();
  await p.evaluate(() => window.__xm.send(document.querySelector('#input').value));
  let gotImg = false;
  for (let i = 0; i < 400; i++) { await sleep(300); gotImg = await p.evaluate(() => !!document.querySelector('.msg.ai .bubble-img img')); if (gotImg) break; }
  out.image = { ms: Date.now() - ti, ok: gotImg };
  await sleep(500);
  await p.screenshot({ path: S + '/09-image-dark.png' });

  // image preview + vision
  await p.evaluate(async (b64) => {
    const bin = atob(b64); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    window.__xm.addFile(new File([u], 'shot.jpg', { type: 'image/jpeg' }));
  }, shotB64);
  await sleep(1200);
  await p.screenshot({ path: S + '/10-preview-dark.png' });
  out.preview = await p.evaluate(() => !document.querySelector('#preview').hidden);
  await p.click('#preview-send');
  for (let i = 0; i < 400; i++) { await sleep(300); if (!(await p.evaluate(() => document.querySelector('#btn-send').disabled))) break; }
  out.vision = await p.evaluate(() => { const bs = document.querySelectorAll('.msg.ai .bubble'); return bs[bs.length - 1].innerText.slice(0, 120); });
  await p.screenshot({ path: S + '/11-vision-dark.png' });

  // file summary
  await p.evaluate(() => window.__xm.addFile(new File(['تقرير أداء: التطبيق شغال، السرعة 0.4 ثانية، مفيش أخطاء، المستخدمين مبسوطين.'], 'تقرير.txt', { type: 'text/plain' })));
  for (let i = 0; i < 300; i++) { await sleep(300); if (!(await p.evaluate(() => document.querySelector('#btn-send').disabled))) break; }
  out.file = await p.evaluate(() => { const bs = document.querySelectorAll('.msg.ai .bubble'); return bs[bs.length - 1].innerText.slice(0, 110); });
  await p.screenshot({ path: S + '/12-file-dark.png' });

  // conversations sheet
  await p.evaluate(() => window.__xm.openSheet('chats')); await sleep(400);
  out.chats = await p.evaluate(() => document.querySelectorAll('#chat-list .item').length);
  await p.screenshot({ path: S + '/13-chats-dark.png' });
  await p.evaluate(() => window.__xm.closeSheets()); await sleep(200);

  // light theme, same conversation
  await p.evaluate(() => window.__xm.setSettings({ theme: 'light' }));
  await p.evaluate(() => { document.documentElement.setAttribute('data-theme', 'light'); });
  await sleep(400);
  await p.screenshot({ path: S + '/14-conv-light.png' });

  // light empty
  await p.click('#btn-newchat'); await sleep(400);
  await p.screenshot({ path: S + '/15-empty-light.png' });

  // light menu
  await p.click('#btn-menu'); await sleep(350);
  await p.screenshot({ path: S + '/16-menu-light.png' });
  await p.evaluate(() => window.__xm.closeSheets()); await sleep(200);

  // long answer / code in light
  await p.evaluate(() => window.__xm.send('اكتب لي كود بايثون يحسب الأعداد الأولية لحد 100 واشرحه'));
  for (let i = 0; i < 300; i++) { await sleep(200); if (!(await p.evaluate(() => document.querySelector('#btn-send').disabled))) break; }
  out.code = await p.evaluate(() => { const bs = document.querySelectorAll('.msg.ai .bubble'); return bs[bs.length - 1].innerText.slice(0, 80); });
  await p.screenshot({ path: S + '/17-code-light.png' });

  // overflow / clipped text check
  out.overflow = await p.evaluate(() => {
    const bad = [];
    document.querySelectorAll('.bubble, .brand-name, .menu-item span, .list .it .n, .ce-t, .ce-s').forEach(el => {
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible') bad.push(el.className + ':' + el.textContent.slice(0, 20));
    });
    return bad;
  });
  out.theme2 = await p.evaluate(() => document.documentElement.getAttribute('data-theme'));
  out.errs = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
