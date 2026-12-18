const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.__clicks=[];window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{window.__clicks.push('listen');},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:360,height:640,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1200);
await p.evaluate(()=>{document.querySelectorAll('input[type=file]').forEach(i=>{i.click=()=>{window.__clicks.push('file:'+(i.id||''));};});});
await p.evaluate(()=>document.querySelector('#btn-img').click()); await sleep(500);
const sheet=await p.evaluate(()=>{const s=document.querySelector('#sheet'); const items=[...document.querySelectorAll('#dyn-sheet .menu-item, #dyn-sheet button')].map(b=>b.textContent.trim()).filter(Boolean); return {open:!s.hidden, items};});
await p.screenshot({path:'/tmp/final/imgsheet.png'});
// tap first item (photo from device)
await p.evaluate(()=>{const bs=[...document.querySelectorAll('#dyn-sheet button')]; const t=bs.find(b=>b.textContent.includes('من الجهاز')); if(t) t.click();});
await sleep(400);
const clicks=await p.evaluate(()=>window.__clicks);
// reopen and tap the describe option
await p.evaluate(()=>{const s=document.querySelector('#sheet'); if(s&&!s.hidden){const c=s.querySelector('.sheet-back'); if(c)c.click();}});
await sleep(300);
await p.evaluate(()=>document.querySelector('#btn-img').click()); await sleep(400);
await p.evaluate(()=>{const bs=[...document.querySelectorAll('#dyn-sheet button')]; const t=bs.find(b=>b.textContent.includes('اوصف')); if(t) t.click();});
await sleep(500);
const mode=await p.evaluate(()=>({imgmodeHidden:document.querySelector('#imgmode').hidden, ph:document.querySelector('#input').placeholder, on:document.querySelector('#btn-img').className}));
await p.screenshot({path:'/tmp/final/imgmode.png'});
console.log(JSON.stringify({sheet,clicks,mode}));
await b.close();
})();
