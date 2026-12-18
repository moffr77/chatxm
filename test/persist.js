const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1100);
await p.evaluate(()=>window.__xm.openSheet('settings')); await sleep(500);
const changed=await p.evaluate(()=>{
  const n=document.querySelector('#set-name'); n.value='محمد'; n.dispatchEvent(new Event('input',{bubbles:true})); n.dispatchEvent(new Event('change',{bubbles:true}));
  const e=document.querySelector('#set-egy'); e.checked=!e.checked; e.dispatchEvent(new Event('change',{bubbles:true}));
  const t=document.querySelector('#theme-switch'); if(t) t.click();
  return true;
});
await sleep(500);
const stored=await p.evaluate(()=>localStorage.getItem('xm.settings'));
await p.reload({waitUntil:'load'}); await sleep(1200);
const after=await p.evaluate(()=>({settings:localStorage.getItem('xm.settings'), theme:document.documentElement.getAttribute('data-theme')}));
console.log(JSON.stringify({stored, after},null,1));
await b.close();
})();
