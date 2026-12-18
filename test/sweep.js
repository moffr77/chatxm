/* every screen, every control: click it, capture console errors and exceptions,
   and record controls that changed nothing in the DOM */
const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{window.__copied=1;},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد تجريبي للاختبار'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
const errs=[];
p.on('console',m=>{ if(m.type()==='error') errs.push('console: '+m.text().slice(0,160)); });
p.on('pageerror',e=>errs.push('pageerror: '+String(e.message).slice(0,160)));
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1200);
const msgs=[]; for(let i=0;i<30;i++) msgs.push({r:i%2?'ai':'user',c:(i%2?'**رد** ':'سؤال ')+i+' '+'كلمة '.repeat(12),t:Date.now()-90000+i*1000});
await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'فحص',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(msgs)}}]));localStorage.setItem('xm.cur','c1');`);
await p.reload({waitUntil:'load'}); await sleep(1400);
const report={};
async function screenState(){ return p.evaluate(()=>({
  mask: (()=>{const m=document.querySelector('#sheet-mask'); return !!(m&&/\bon\b/.test(m.className));})(),
  view: (()=>{const v=document.querySelector('.sheet-view[data-view]:not([hidden])'); return v?v.getAttribute('data-view'):'';})(),
  len: document.body.innerText.length, hash: document.body.innerText.slice(0,80)
})); }
async function sweepScreen(name){
  const before=await screenState();
  const btns=await p.evaluate(()=>[...document.querySelectorAll('button:not([disabled])')].filter(b=>b.offsetParent).map((b,i)=>({i, id:b.id||'', txt:(b.textContent||'').trim().slice(0,18), cls:b.className.slice(0,30)})));
  const dead=[], errsBefore=errs.length;
  for(const btn of btns){
    await p.evaluate((i)=>{ const list=[...document.querySelectorAll('button:not([disabled])')].filter(b=>b.offsetParent); if(list[i]) list[i].click(); }, btn.i);
    await sleep(220);
    const after=await screenState();
    const changed = after.len!==before.len || after.mask!==before.mask || after.view!==before.view || after.hash!==before.hash;
    if(!changed) dead.push(btn.txt||btn.id||btn.cls);
    // get back to the same screen
    if(after.mask && !before.mask){ await p.evaluate(()=>{ try{ window.__xm.closeSheets(); }catch(e){} }); await sleep(150); }
    if(before.view){ await p.evaluate((v)=>{ try{ window.__xm.openSheet(v); }catch(e){} }, before.view); await sleep(200); }
  }
  report[name]={controls:btns.length, dead, newErrors:errs.slice(errsBefore)};
}
await sweepScreen('chat');
for(const v of ['menu','chats','files','memory','saved','settings','about']){
  await p.evaluate((v)=>{ try{ window.__xm.openSheet(v); }catch(e){} }, v); await sleep(500);
  await sweepScreen('view:'+v);
  await p.evaluate(()=>{ try{ window.__xm.closeSheets(); }catch(e){} }); await sleep(300);
}
console.log(JSON.stringify({report, allErrors:errs},null,1));
await b.close();
})();
