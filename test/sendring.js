const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:360,height:640,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1200);
await p.focus('#input'); await sleep(300);
const m=await p.evaluate(()=>{const s=getComputedStyle(document.querySelector('#btn-send'));const c=getComputedStyle(document.querySelector('#composer'));return {sendBorder:s.borderWidth+' '+s.borderColor, sendBg:s.backgroundImage.slice(0,30), sendColor:s.color, composerBorder:c.borderColor};});
await p.screenshot({path:'/tmp/final/sendring.png'});
console.log(JSON.stringify(m));
await b.close();
})();
