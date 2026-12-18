const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد تجريبي قصير'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG','--js-flags=--expose-gc']});
const p=await b.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,90))); p.on('console',m=>{if(m.type()==='error')errs.push('c:'+m.text().slice(0,90));});
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1100);
const snap=async()=>p.evaluate(()=>({nodes:document.querySelectorAll('*').length, msgs:document.querySelectorAll('.msg').length, heap: performance.memory? Math.round(performance.memory.usedJSHeapSize/1048576):null, ls: JSON.stringify(localStorage).length}));
const s0=await snap();
for(let i=0;i<60;i++){
  await p.evaluate((i)=>{const t=document.querySelector('#input'); t.value='رسالة رقم '+i; t.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();}, i);
  await sleep(160);
  await p.waitForFunction(()=>!document.querySelector('#btn-send.stop'),{timeout:3000}).catch(()=>{});
}
await sleep(1500);
const s1=await snap();
// switch chats and back
await p.evaluate(()=>document.querySelector('#btn-newchat').click()); await sleep(400);
await p.evaluate(()=>{const cs=JSON.parse(localStorage.getItem('xm.chats')); window.__xm.open(cs[cs.length-1].id);}); await sleep(600);
const s2=await snap();
// theme thrash
for(let i=0;i<10;i++){ await p.evaluate(()=>{const t=document.querySelector('#theme-switch'); if(t) t.click();}); await sleep(60); }
const s3=await snap();
console.log(JSON.stringify({s0,s1,s2,s3,errs},null,1));
await b.close();
})();
