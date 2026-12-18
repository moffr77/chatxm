const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1400);
const st=await p.evaluate(()=>{
  const mask=document.querySelector('#sheet-mask'), sheet=document.querySelector('#sheet');
  return {maskOn: mask? mask.className:'', sheetHidden: sheet? sheet.hidden : null, views:[...document.querySelectorAll('[data-view]')].map(e=>({v:e.getAttribute('data-view'), tag:e.tagName, cls:e.className, hidden:!!e.hidden, off: !e.offsetParent}))};
});
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(800);
const st2=await p.evaluate(()=>{
  const mask=document.querySelector('#sheet-mask');
  return {maskClass: mask?mask.className:'', textLen: document.body.innerText.length, menuVisible: !!document.querySelector('[data-view="menu"]').offsetParent};
});
await p.screenshot({path:'/tmp/final/menudbg.png'});
console.log(JSON.stringify({st, st2},null,1).slice(0,1500));
await b.close();
})();
