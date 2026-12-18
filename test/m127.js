const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
for(const [w,h] of [[360,640],[800,360]]){
  const p=await b.newPage();
  await p.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<900,hasTouch:w<900});
  await p.evaluateOnNewDocument(BRIDGE);
  await p.goto(URL,{waitUntil:'load'}); await sleep(1200);
  const m=await p.evaluate(()=>{
    const r=s=>{const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return {h:Math.round(b.height), w:Math.round(b.width), cs:{pad:getComputedStyle(e).padding, minH:getComputedStyle(e).minHeight, fs:getComputedStyle(e).fontSize, lh:getComputedStyle(e).lineHeight, disp:getComputedStyle(e).display, mb:getComputedStyle(e).marginBottom}};};
    return {wrap:r('.composer-wrap'), composer:r('#composer'), actions:r('#composer-actions'), ta:r('#input'), send:r('#btn-send'), attach:r('#btn-attach'), vp:window.innerHeight, bodyH:Math.round(document.body.getBoundingClientRect().height)};
  });
  console.log(w+'x'+h, JSON.stringify(m,null,0));
  await p.close();
}
await b.close();
})();
