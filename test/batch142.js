const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.__print=null;window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:(n,t)=>{window.__file={n,t};},savePdf:()=>{},printHtml:(h)=>{window.__print=h;},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(600);
// 100-message chat + a short one
await p.evaluate(()=>{
  const many=[]; for(let i=0;i<100;i++) many.push({r:i%2?'ai':'user', c:(i%2?'رد رقم ':'سؤال رقم ')+(i+1)+' — الدولار في البنك المركزي النهاردة'});
  localStorage.clear();
  localStorage.setItem('xm.chats',JSON.stringify([
    {id:'big',title:'محادثة طويلة',ts:Date.now(),msgs:many},
    {id:'c2',title:'محادثة السفر',ts:Date.now()-5000,arch:true,msgs:[{r:'user',c:'عايز أروح أسوان'},{r:'ai',c:'القطار 12 ساعة.'}]}
  ]));
});
await p.reload({waitUntil:'load'}); await sleep(1600);
const R={};
R.rendered80 = await p.evaluate(()=>document.querySelectorAll('#msgs .msg').length);

// 1) memory cap 40
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(250);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="settings"]').click()); await sleep(400);
await p.evaluate(()=>document.querySelector('#mem-cap .seg-b[data-mem="40"]').click()); await sleep(600);
R.rendered40 = await p.evaluate(()=>document.querySelectorAll('#msgs .msg').length);
R.memSaved = await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.settings')).memCap);
await p.evaluate(()=>{document.querySelector('#sheet-mask').classList.remove('on');}); await sleep(200);

// 2) print pdf html
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(200);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="export"]').click()); await sleep(300);
await p.evaluate(()=>document.querySelector('#exp-pdf').click()); await sleep(500);
const html = await p.evaluate(()=>window.__print);
if(html) fs.writeFileSync('/downloads/chat-print.html', html);
R.printHtml = html ? {len:html.length, hasTitle:html.includes('CHAT XM'), msgs:(html.match(/class="m /g)||[]).length} : null;
await p.evaluate(()=>{document.querySelector('.sheet-view[data-view="export"] .sheet-back').click();}); await sleep(200);
await p.evaluate(()=>{document.querySelector('#sheet-mask').classList.remove('on');}); await sleep(200);

// 3) delete confirm
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(200);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click()); await sleep(500);
await p.evaluate(()=>document.querySelector('#btn-arch-toggle').click()); await sleep(500);
await p.evaluate(()=>{const rows=[...document.querySelectorAll('#chat-list .item')]; const row=rows.find(r=>r.textContent.includes('السفر')); row.querySelector('.x').click();}); await sleep(400);
await p.evaluate(()=>{const it=[...document.querySelectorAll('.sheet-view[data-view="dyn"] .menu-item')].find(x=>x.textContent.includes('امسح')); it&&it.click();}); await sleep(500);
R.confirmSheet = await p.evaluate(()=>({title:(document.querySelector('#dyn-sheet .sheet-head span:last-child')||{}).textContent, items:[...document.querySelectorAll('.sheet-view[data-view="dyn"] .menu-item')].map(x=>x.textContent.trim())}));
await p.evaluate(()=>{const it=[...document.querySelectorAll('.sheet-view[data-view="dyn"] .menu-item')].find(x=>x.textContent.includes('لا، سيبها')); it&&it.click();}); await sleep(400);
R.afterCancel = await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).length);
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(200);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click()); await sleep(400);
R.viewRows = await p.evaluate(()=>[...document.querySelectorAll('#chat-list .item .n')].map(x=>x.textContent));
await p.evaluate(()=>{const rows=[...document.querySelectorAll('#chat-list .item')]; const row=rows.find(r=>r.textContent.includes('السفر'))||rows[0]; row.querySelector('.x').click();}); await sleep(400);
await p.evaluate(()=>{const it=[...document.querySelectorAll('.sheet-view[data-view="dyn"] .menu-item')].find(x=>x.textContent.includes('امسح')); it&&it.click();}); await sleep(400);
await p.evaluate(()=>{const it=[...document.querySelectorAll('.sheet-view[data-view="dyn"] .menu-item')].find(x=>x.textContent.includes('أيوه')); it&&it.click();}); await sleep(500);
R.afterConfirm = await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).length);
await p.evaluate(()=>{document.querySelector('#sheet-mask').classList.remove('on');}); await sleep(200);

// 4) backup roundtrip
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(200);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="settings"]').click()); await sleep(300);
await p.evaluate(()=>document.querySelector('#btn-export').click()); await sleep(500);
const backup = await p.evaluate(()=>window.__file && window.__file.t);
R.backup = backup ? {bytes:backup.length, chats:JSON.parse(backup).chats.length, hasArch:backup.includes('"arch":true')} : null;
await p.evaluate(()=>{localStorage.setItem('xm.chats','[]');});
const imported = await p.evaluate((t)=>{ try { window.__xm.importText(t); return true; } catch(e){ return String(e); } }, backup);
await sleep(600);
R.restored = await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).length);
R.errs=errs;
console.log(JSON.stringify(R,null,1));
await b.close();
})();
