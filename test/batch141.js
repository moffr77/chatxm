const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.__sharedImg=null;window.__saved=null;window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},savePdf:()=>{},saveImage:(d,n)=>{window.__saved={d,n};},shareImage:(d,n)=>{window.__sharedImg={len:d.length,n:n,head:d.slice(0,30)};},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(700);
await p.evaluate(()=>{localStorage.clear();localStorage.setItem('xm.chats',JSON.stringify([
 {id:'c1',title:'محادثة الدولار',ts:Date.now(),msgs:[
  {r:'user',c:'سعر الدولار النهاردة كام؟'},
  {r:'ai',c:'الدولار استقر عند 54.22 جنيه في البنك المركزي النهاردة، وده سعر البيع والشراء الرسمي.'},
  {r:'user',c:'واليورو؟'},
  {r:'ai',c:'اليورو حوالي 58 جنيه.'}
 ]},
 {id:'c2',title:'محادثة السفر',ts:Date.now()-5000,msgs:[{r:'user',c:'عايز أروح أسوان'},{r:'ai',c:'القطار لأسوان بياخد 12 ساعة.'}]}
]));});
await p.reload({waitUntil:'load'}); await sleep(1500);
const R={};

// 1) chat image
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(250);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="export"]').click()); await sleep(400);
await p.evaluate(()=>document.querySelector('#exp-img').click()); await sleep(900);
R.image = await p.evaluate(()=>window.__sharedImg);
const dataUrl = await p.evaluate(()=>window.__sharedImg && window.__sharedImg.d ? null : null);
// capture the actual data url by re-running the generator and reading it
const full = await p.evaluate(()=>{ try { return document.querySelector('#exp-img') && (function(){ return null; })(); } catch(e){ return null; } });
await p.evaluate(()=>{document.querySelector('.sheet-view[data-view="export"] .sheet-back').click();}); await sleep(200);
await p.evaluate(()=>{document.querySelector('#sheet-mask').classList.remove('on');}); await sleep(200);

// 2) archive
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(250);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click()); await sleep(500);
R.chatRowsBefore = await p.evaluate(()=>[...document.querySelectorAll('#chat-list .item .n')].map(x=>x.textContent));
await p.evaluate(()=>{const rows=[...document.querySelectorAll('#chat-list .item')]; const row=rows.find(r=>r.textContent.includes('السفر')); row.querySelector('.x, button').click();}); await sleep(500);
R.rowSheet = await p.evaluate(()=>[...document.querySelectorAll('.sheet-view[data-view="dyn"] .menu-item')].map(x=>x.textContent.trim()));
await p.evaluate(()=>{const it=[...document.querySelectorAll('.sheet-view[data-view="dyn"] .menu-item')].find(x=>x.textContent.includes('أرشف')); it&&it.click();}); await sleep(600);
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(250);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click()); await sleep(500);
R.chatRowsAfterArchive = await p.evaluate(()=>[...document.querySelectorAll('#chat-list .item .n')].map(x=>x.textContent));
R.toggleLabel = await p.evaluate(()=>document.querySelector('#btn-arch-toggle').textContent);
await p.evaluate(()=>document.querySelector('#btn-arch-toggle').click()); await sleep(500);
R.archView = await p.evaluate(()=>({rows:[...document.querySelectorAll('#chat-list .item .n')].map(x=>x.textContent), label:document.querySelector('#btn-arch-toggle').textContent}));
await p.evaluate(()=>{const it=[...document.querySelectorAll('#chat-list .item')]; const row=it.find(r=>r.textContent.includes('السفر')); row.querySelector('.x, button').click();}); await sleep(400);
await p.evaluate(()=>{const m=[...document.querySelectorAll('.sheet-view[data-view="dyn"] .menu-item')].find(x=>x.textContent.includes('شيلها')); m&&m.click();}); await sleep(400);
await p.evaluate(()=>{document.querySelector('#sheet-mask').classList.remove('on');}); await sleep(300);

// 3) draft persistence
await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='مسودة نص كده'; i.dispatchEvent(new Event('input',{bubbles:true}));}); await sleep(900);
R.draftSaved = await p.evaluate(()=>{const c=JSON.parse(localStorage.getItem('xm.chats')); return (c.find(x=>x.id==='c1')||{}).draft;});
await p.reload({waitUntil:'load'}); await sleep(1500);
R.draftRestored = await p.evaluate(()=>document.querySelector('#input').value);

// 4) regen / continue row
R.lastActs = await p.evaluate(()=>[...document.querySelectorAll('.last-acts .mini')].map(x=>x.textContent));
R.errs=errs;
console.log(JSON.stringify(R,null,1));
await b.close();
})();
