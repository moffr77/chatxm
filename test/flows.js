const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.__shared=0;window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{window.__shared++;},speak:()=>{window.__spoke=1;},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد تجريبي'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,120))); p.on('console',m=>{if(m.type()==='error')errs.push('c:'+m.text().slice(0,120));});
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(700);
await p.evaluate(()=>localStorage.clear());
await p.reload({waitUntil:'load'}); await sleep(1300);
const R={};
const send=async(t)=>{ await p.evaluate((t)=>{const i=document.querySelector('#input'); i.value=t; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();}, t); };
// 1) first send + new chat + rename + pin
await send('أول رسالة'); await sleep(1200);
R.afterFirst=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).length);
await p.evaluate(()=>document.querySelector('#btn-newchat').click()); await sleep(700);
await send('محادثة تانية'); await sleep(1200);
R.chats=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).map(c=>({t:c.title,n:c.msgs.length})));
// 2) long input growth + overflow
await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='كلمة '.repeat(400); i.dispatchEvent(new Event('input',{bubbles:true}));});
await sleep(400);
R.longInput=await p.evaluate(()=>{const i=document.querySelector('#input'); const cs=getComputedStyle(i); return {h:Math.round(i.getBoundingClientRect().height), maxH:cs.maxHeight, overflowY:cs.overflowY, pageOverflow: document.documentElement.scrollWidth>window.innerWidth};});
await p.evaluate(()=>{const i=document.querySelector('#input'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true}));});
// 3) theme toggle x6 persists
for(let i=0;i<6;i++){ await p.evaluate(()=>{const s=document.querySelector('#set-theme'); if(s) s.click(); else { const b=document.querySelector('[data-view="settings"]'); } }); await sleep(120); }
R.theme=await p.evaluate(()=>localStorage.getItem('xm.theme'));
// 4) backup export contains chats, and import roundtrip
const backup=await p.evaluate(()=>window.__xm.backup());
R.backup={len:backup.length, hasChats:backup.includes('محادثة تانية')};
const imported=await p.evaluate((t)=>{ try{ window.__xm.importText(t); return 'ok'; }catch(e){ return 'throw '+e.message; } }, backup);
await sleep(800);
R.import={res:imported, chats:await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).length)};
// 5) in-thread search (if present) and model switch
R.modelSwitch=await p.evaluate(()=>{ try{ window.__xm.setSettings({model:'xm-pro'}); return JSON.parse(localStorage.getItem('xm.settings')||'{}').model||'set'; }catch(e){ return 'err'; } });
// 6) rotate while a sheet is open
await p.evaluate(()=>{ try{ window.__xm.openSheet('settings'); }catch(e){} }); await sleep(400);
await p.setViewport({width:800,height:360,deviceScaleFactor:2,isMobile:false,hasTouch:false}); await sleep(600);
R.rotate=await p.evaluate(()=>{const m=document.querySelector('#sheet-mask'); const sh=document.querySelector('#sheet'); const r=sh?sh.getBoundingClientRect():null; return {open:!!(m&&/\bon\b/.test(m.className)), sheetH:r?Math.round(r.height):0, vpH:window.innerHeight, overflow: document.documentElement.scrollWidth>window.innerWidth};});
await p.evaluate(()=>{ try{ window.__xm.closeSheets(); }catch(e){} });
// 7) rapid chat switching
await p.evaluate(()=>{const cs=JSON.parse(localStorage.getItem('xm.chats')); window.__ids=cs.map(c=>c.id);});
for(let i=0;i<12;i++){ await p.evaluate((i)=>{ const ids=window.__ids; window.__xm.open(ids[i%ids.length]); }, i); await sleep(90); }
await sleep(600);
R.switching=await p.evaluate(()=>({msgs:document.querySelectorAll('.msg').length, errors:0}));
R.errs=errs;
console.log(JSON.stringify(R,null,1));
await b.close();
})();
