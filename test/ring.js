const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:360,height:640,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
const r1=await p.evaluate(()=>{
  const c=document.querySelector('#composer'); const cs=getComputedStyle(c);
  const root=getComputedStyle(document.documentElement);
  return {themeAttr:document.documentElement.getAttribute('data-theme'), bodyTheme:document.body.getAttribute('data-theme'),
    accent:root.getPropertyValue('--accent').trim(), glow:root.getPropertyValue('--glow').trim(),
    border:cs.borderColor, shadow:cs.boxShadow, focused:document.activeElement && document.activeElement.id};
});
await p.focus('#input'); await sleep(300);
const r2=await p.evaluate(()=>{
  const c=document.querySelector('#composer'); const cs=getComputedStyle(c);
  return {border:cs.borderColor, shadow:cs.boxShadow, active:document.activeElement.id};
});
console.log(JSON.stringify({before:r1,after:r2},null,1));
await b.close();
})();
