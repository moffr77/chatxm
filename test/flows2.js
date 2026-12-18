const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,90)));
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1100);
const R={};
// settings: fill name + save
await p.evaluate(()=>window.__xm.openSheet('settings')); await sleep(400);
await p.evaluate(()=>{ const n=document.querySelector('#set-name'); n.value='محمد'; n.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-save-settings').click(); });
await sleep(600);
await p.reload({waitUntil:'load'}); await sleep(1100);
R.namePersisted=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.settings')||'{}').name||'');
R.promptHasName=await p.evaluate(()=>{ const s=window.__xm.state(); return s.settings.name; });
// two chats, delete one via the chats sheet
await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='محادثة أ'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
await sleep(1200);
await p.evaluate(()=>document.querySelector('#btn-newchat').click()); await sleep(600);
await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='محادثة ب'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
await sleep(1200);
R.chatsBefore=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).length);
await p.evaluate(()=>window.__xm.openSheet('chats')); await sleep(500);
R.rowActions=await p.evaluate(()=>{ const x=document.querySelector('#chat-list .it .x'); if(!x) return 'no x button'; x.click(); return 'clicked'; });
await sleep(600);
R.confirmSheet=await p.evaluate(()=>[...document.querySelectorAll('#dyn-sheet .menu-item')].map(b=>b.textContent.trim()));
await p.evaluate(()=>{ const b=[...document.querySelectorAll('#dyn-sheet .menu-item')].find(x=>/امسح/.test(x.textContent)); if(b) b.click(); });
await sleep(800);
R.chatsAfter=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).length);
// offline send
await p.setOfflineMode(true);
await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='وانت أوفلاين'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
await sleep(3000);
R.offline=await p.evaluate(()=>{const bs=[...document.querySelectorAll('.msg.ai .bubble')]; return bs.length? bs[bs.length-1].innerText.slice(0,60):'no reply';});
await p.setOfflineMode(false);
// back button behaviour
R.back=await p.evaluate(()=>{ window.__xm.openSheet('menu'); const a=window.__xm.back(); const b=window.__xm.back(); return {inSheet:a, atRoot:b}; });
R.errs=errs;
console.log(JSON.stringify(R,null,1));
await b.close();
})();
