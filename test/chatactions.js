const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{window.__shared=1;},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,90)));
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>{ const cs=[{id:'c1',title:'واحدة',ts:Date.now()-5000,model:'xm-smart',msgs:[{r:'user',c:'أ',t:Date.now()-6000},{r:'ai',c:'ب',t:Date.now()-5000}]},{id:'c2',title:'اتنين',ts:Date.now()-3000,model:'xm-smart',msgs:[{r:'user',c:'ج',t:Date.now()-4000},{r:'ai',c:'د',t:Date.now()-3000}]}]; localStorage.setItem('xm.chats',JSON.stringify(cs)); localStorage.setItem('xm.cur','c2'); });
await p.reload({waitUntil:'load'}); await sleep(1200);
await p.evaluate(()=>window.__xm.openSheet('chats')); await sleep(600);
const R={};
R.rows=await p.evaluate(()=>document.querySelectorAll('#chat-list .item').length);
await p.evaluate(()=>{ const m=document.querySelector('#chat-list .item .more'); if(m) m.click(); });
await sleep(600);
R.menu=await p.evaluate(()=>[...document.querySelectorAll('#dyn-sheet .menu-item')].map(b=>b.textContent.trim()));
// pin
await p.evaluate(()=>{ const b=[...document.querySelectorAll('#dyn-sheet .menu-item')].find(x=>/ثبّت|تثبيت/.test(x.textContent)); if(b) b.click(); });
await sleep(600);
R.pinned=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).map(c=>({t:c.title,pin:!!c.pin})));
// export (share bridge)
await p.evaluate(()=>window.__xm.openSheet('chats')); await sleep(500);
await p.evaluate(()=>{ const m=document.querySelector('#chat-list .item .more'); if(m) m.click(); }); await sleep(500);
await p.evaluate(()=>{ const b=[...document.querySelectorAll('#dyn-sheet .menu-item')].find(x=>/صدّر|شارك|مشاركة/.test(x.textContent)); if(b) b.click(); });
await sleep(700);
R.shared=await p.evaluate(()=>!!window.__shared);
// delete
await p.evaluate(()=>window.__xm.openSheet('chats')); await sleep(500);
await p.evaluate(()=>{ const m=document.querySelector('#chat-list .item .more'); if(m) m.click(); }); await sleep(500);
await p.evaluate(()=>{ const b=[...document.querySelectorAll('#dyn-sheet .menu-item')].find(x=>/امسح/.test(x.textContent)); if(b) b.click(); });
await sleep(700);
R.afterDeleteAsk=await p.evaluate(()=>({menu:[...document.querySelectorAll('#dyn-sheet .menu-item')].map(b=>b.textContent.trim()), toast:(document.querySelector('#toast')||{}).innerText||''}));
await p.evaluate(()=>{ const b=[...document.querySelectorAll('#dyn-sheet .menu-item, #toast button')].find(x=>/امسح/.test(x.textContent)); if(b) b.click(); });
await sleep(800);
R.chatsAfter=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).length);
R.errs=errs;
console.log(JSON.stringify(R,null,1));
await b.close();
})();
