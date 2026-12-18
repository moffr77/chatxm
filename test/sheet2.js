const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:360,height:640,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1100);
await p.focus('#input'); await sleep(250);
const ring=await p.evaluate(()=>{const cs=getComputedStyle(document.querySelector('#composer'));return {border:cs.borderColor, shadow:cs.boxShadow.slice(0,80)};});
await p.screenshot({path:'/tmp/final/ringfix.png'});
await p.evaluate(()=>document.querySelector('#btn-img').click()); await sleep(500);
const head=await p.evaluate(()=>{
  const h=document.querySelector('#dyn-sheet .sheet-head');
  const kids=[...h.children].map(c=>({t:c.tagName+':'+c.textContent.trim(), x:Math.round(c.getBoundingClientRect().x), w:Math.round(c.getBoundingClientRect().width), fw:getComputedStyle(c).fontWeight, bg:getComputedStyle(c).backgroundColor, bw:getComputedStyle(c).borderWidth}));
  return {dir:getComputedStyle(h).flexDirection, kids};
});
await p.screenshot({path:'/tmp/final/sheetfix.png'});
// static sheet too (menu)
await p.evaluate(()=>{document.querySelector('#dyn-sheet')&&document.querySelector('#dyn-sheet').remove(); const s=document.querySelector('#sheet'); if(s) s.hidden=true;});
console.log(JSON.stringify({ring,head},null,1));
await b.close();
})();
