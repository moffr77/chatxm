const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>{
  localStorage.clear();
  const msgs=[
    {r:'user',c:'سعر الدولار النهاردة كام؟'},
    {r:'ai',c:'الدولار استقر عند 54.22 جنيه في البنك المركزي.'},
    {r:'user',c:'واليورو؟'},
    {r:'ai',c:'اليورو حوالي 58 جنيه.'},
    {r:'user',c:'شكرًا'},
    {r:'ai',c:'العفو، أي وقت.'}
  ];
  localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'تجربة البحث',ts:Date.now(),msgs}]));
});
await p.reload({waitUntil:'load'}); await sleep(1400);
const out={};
await p.evaluate(()=>{document.querySelector('#btn-menu').click();});
await sleep(300);
await p.evaluate(()=>{ document.querySelector('.menu-item[data-act="find"]').click(); });
await sleep(400);
out.opened=await p.evaluate(()=>({barHidden:document.getElementById('find-bar').hidden, focused:document.activeElement&&document.activeElement.id}));
await p.evaluate(()=>{const i=document.getElementById('find-input'); i.value='الدولار'; i.dispatchEvent(new Event('input',{bubbles:true}));});
await sleep(500);
out.first=await p.evaluate(()=>({count:document.getElementById('find-count').textContent, hits:document.querySelectorAll('.msg.hit').length, now:document.querySelectorAll('.msg.hit-now').length}));
await p.evaluate(()=>{document.getElementById('find-next').click();});
await sleep(500);
out.second=await p.evaluate(()=>({count:document.getElementById('find-count').textContent, nowIdx:(document.querySelector('.msg.hit-now')||{}).dataset?document.querySelector('.msg.hit-now').dataset.i:null}));
await p.evaluate(()=>{document.getElementById('find-prev').click();});
await sleep(400);
out.back=await p.evaluate(()=>document.getElementById('find-count').textContent);
await p.evaluate(()=>{document.getElementById('find-close').click();});
await sleep(300);
out.closed=await p.evaluate(()=>({barHidden:document.getElementById('find-bar').hidden, hits:document.querySelectorAll('.msg.hit').length}));
await p.screenshot({path:'/downloads/find.png'});
await p.evaluate(()=>{document.querySelector('#btn-menu').click();}); await sleep(200);
await p.evaluate(()=>{document.querySelector('.menu-item[data-act="find"]').click();}); await sleep(200);
await p.evaluate(()=>{const i=document.getElementById('find-input'); i.value='الدولار'; i.dispatchEvent(new Event('input',{bubbles:true}));}); await sleep(600);
await p.screenshot({path:'/downloads/find-open.png'});
console.log(JSON.stringify({...out,errs},null,1));
await b.close();
})();
