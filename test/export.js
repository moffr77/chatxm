const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.__shared=null;window.ChatXmNative={platform:()=>'android',copy:()=>{},share:(t)=>{window.__shared=String(t).slice(0,80);},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,90)));
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>{ const cs=[{id:'c1',title:'واحدة',ts:Date.now()-5000,model:'xm-smart',msgs:[{r:'user',c:'أ',t:Date.now()-6000},{r:'ai',c:'ب',t:Date.now()-5000}]}]; localStorage.setItem('xm.chats',JSON.stringify(cs)); localStorage.setItem('xm.cur','c1'); });
await p.reload({waitUntil:'load'}); await sleep(1200);
await p.evaluate(()=>window.__xm.openSheet('chats')); await sleep(500);
await p.evaluate(()=>document.querySelector('#chat-list .item .more').click()); await sleep(500);
await p.evaluate(()=>{ const b=[...document.querySelectorAll('#dyn-sheet .menu-item')].find(x=>/ابعت المحادثة/.test(x.textContent)); if(b) b.click(); });
await sleep(700);
const shared=await p.evaluate(()=>window.__shared);
// delete then undo
await p.evaluate(()=>window.__xm.openSheet('chats')); await sleep(400);
await p.evaluate(()=>document.querySelector('#chat-list .item .more').click()); await sleep(400);
await p.evaluate(()=>{ const b=[...document.querySelectorAll('#dyn-sheet .menu-item')].find(x=>/امسح المحادثة/.test(x.textContent)); if(b) b.click(); });
await sleep(600);
const afterDel=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).length);
const undo=await p.evaluate(()=>{ const t=document.querySelector('#toast'); const b=t? [...t.querySelectorAll('button,a')].find(x=>/رجّع/.test(x.textContent)) : null; if(b){ b.click(); return true; } return false; });
await sleep(800);
const afterUndo=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).length);
console.log(JSON.stringify({shared, afterDel, undoClicked:undo, afterUndo, errs}));
await b.close();
})();
