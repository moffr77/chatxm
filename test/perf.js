const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد تجريبي'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const out={};
// 1) cold start
{
 const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e.message)));
 await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
 const t0=Date.now();
 await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
 const tLoad=Date.now()-t0;
 await p.waitForFunction(()=>{const s=document.querySelector('#scr-splash'); return !s || getComputedStyle(s).display==='none' || !s.offsetParent;},{timeout:8000}).catch(()=>{});
 const tReady=Date.now()-t0;
 const nav=await p.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0]||{}; return {dom:Math.round(n.domContentLoadedEventEnd||0), load:Math.round(n.loadEventEnd||0), paint: (performance.getEntriesByType('paint')||[]).map(x=>({n:x.name,t:Math.round(x.startTime)}))};});
 out.coldStart={loadMs:tLoad, splashGoneMs:tReady, nav, errs};
 await p.close();
}
// 2) long chat render + interactions
for(const n of [50,200,400]){
 const p=await b.newPage();
 await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
 await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(800);
 const msgs=[]; for(let i=0;i<n;i++) msgs.push({r:i%2?'ai':'user',c:(i%2?'**رد** ':'سؤال ')+i+' '+'كلمة '.repeat(14),t:Date.now()-n*1000+i*1000});
 await p.evaluate((m)=>localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'طويلة',ts:Date.now(),model:'xm-smart',msgs:m}])),msgs);
 await p.evaluate(()=>localStorage.setItem('xm.cur','c1'));
 const t0=Date.now();
 await p.reload({waitUntil:'load'});
 await p.waitForFunction(()=>document.querySelectorAll('.msg').length>0,{timeout:15000}).catch(()=>{});
 const renderMs=Date.now()-t0;
 await sleep(600);
 const st=await p.evaluate(()=>({msgs:document.querySelectorAll('.msg').length, nodes:document.querySelectorAll('*').length, ls:JSON.stringify(localStorage).length}));
 // scroll burst
 const scroll=await p.evaluate(async()=>{ const m=document.querySelector('#msgs'); const t=performance.now(); for(let i=0;i<40;i++){ m.scrollTop=m.scrollHeight-i*400; m.dispatchEvent(new Event('scroll')); } await new Promise(r=>requestAnimationFrame(r)); return Math.round(performance.now()-t); });
 // open a sheet + theme toggle cost
 const openMs=await p.evaluate(async()=>{ const t=performance.now(); window.__xm.openSheet('settings'); await new Promise(r=>requestAnimationFrame(r)); const d=performance.now()-t; window.__xm.closeSheets(); return Math.round(d); });
 out['chat'+n]={renderMs, ...st, scroll40Ms:scroll, openSheetMs:openMs};
 await p.close();
}
// 3) send latency + 20 rapid sends
{
 const p=await b.newPage();
 await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
 await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1000);
 const sendMs=await p.evaluate(async()=>{
   const t=document.querySelector('#input'); t.value='اختبار السرعة'; t.dispatchEvent(new Event('input',{bubbles:true}));
   const t0=performance.now(); document.querySelector('#btn-send').click();
   const start=performance.now();
   while(performance.now()-start<3000){ if(document.querySelectorAll('.msg.ai').length>0) break; await new Promise(r=>setTimeout(r,10)); }
   return Math.round(performance.now()-t0);
 });
 for(let i=0;i<20;i++){ await p.evaluate((i)=>{const t=document.querySelector('#input'); t.value='سريع '+i; t.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();}, i); await sleep(120); }
 await sleep(2500);
 const st=await p.evaluate(()=>({msgs:document.querySelectorAll('.msg').length, dup: (()=>{const s=JSON.parse(localStorage.getItem('xm.chats'))[0].msgs.map(m=>m.c); return s.length-new Set(s).size;})(), busy:!!document.querySelector('#btn-send.stop')}));
 out.send={firstReplyMs:sendMs, ...st};
 await p.close();
}
console.log(JSON.stringify(out,null,1));
await b.close();
})();
