const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.__b={copy:0,share:0,speak:0,saveFile:0,saveImage:0,shareImage:0,listen:0};
window.ChatXmNative={platform:()=>'android',copy:()=>{window.__b.copy++;return true;},share:()=>{window.__b.share++;},speak:()=>{window.__b.speak++;},speakQueued:()=>{window.__b.speak++;},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{window.__b.listen++;},saveFile:()=>{window.__b.saveFile++;},saveImage:()=>{window.__b.saveImage++;},shareImage:()=>{window.__b.shareImage++;},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد فيه **عريض** وكود:\\n\\n\`\`\`js\\nlet a=1;\\n\`\`\`'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,100))); p.on('console',m=>{if(m.type()==='error')errs.push('c:'+m.text().slice(0,100));});
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1000);
const R={};
await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='سؤال فيه كود'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
await sleep(1500);
R.rendered=await p.evaluate(()=>({bold:document.querySelectorAll('.msg.ai .bubble strong').length, pre:document.querySelectorAll('.msg.ai .bubble pre').length, tools:document.querySelectorAll('.msg.ai .msg-tools .mini').length}));
// copy
await p.evaluate(()=>{const b=[...document.querySelectorAll('.msg.ai .mini')].find(x=>/نسخ/.test(x.textContent)); if(b) b.click();});
await sleep(600);
// speak
await p.evaluate(()=>{const b=[...document.querySelectorAll('.msg.ai .mini')].find(x=>/اسمع/.test(x.textContent)); if(b) b.click();});
await sleep(600);
// more menu -> share
await p.evaluate(()=>{const b=[...document.querySelectorAll('.msg.ai .mini')].find(x=>/المزيد/.test(x.textContent)); if(b) b.click();});
await sleep(500);
R.moreMenu=await p.evaluate(()=>[...document.querySelectorAll('#dyn-sheet .menu-item')].map(b=>b.textContent.trim()));
await p.evaluate(()=>{const b=[...document.querySelectorAll('#dyn-sheet .menu-item')].find(x=>/مشاركة/.test(x.textContent)); if(b) b.click();});
await sleep(500);
R.bridge=await p.evaluate(()=>window.__b);
// settings toggles persist
await p.evaluate(()=>window.__xm.openSheet('settings')); await sleep(400);
const before=await p.evaluate(()=>JSON.stringify(JSON.parse(localStorage.getItem('xm.settings'))));
await p.evaluate(()=>{const c=document.querySelector('#set-egy'); if(c){ c.checked=!c.checked; c.dispatchEvent(new Event('change',{bubbles:true})); }});
await sleep(300);
await p.reload({waitUntil:'load'}); await sleep(1000);
R.settings={before:before.slice(0,60), after:(await p.evaluate(()=>localStorage.getItem('xm.settings')||'')).slice(0,60), persisted: await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('xm.settings')||'{}'); return {egy:s.egy, theme:s.theme, model:s.model};})};
// delete the chat from the chats sheet
await p.evaluate(()=>window.__xm.openSheet('chats')); await sleep(400);
R.chatsBefore=await p.evaluate(()=>document.querySelectorAll('#chat-list .it').length);
R.errs=errs;
console.log(JSON.stringify(R,null,1));
await b.close();
})();
