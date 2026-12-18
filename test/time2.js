const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:360,height:640,deviceScaleFactor:3,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(800);
const msgs=[{r:'user',c:'سؤال',t:Date.now()-60000},{r:'ai',c:'رد',t:Date.now()-50000,tFirst:2340},{r:'ai',c:'رد تاني',t:Date.now()-40000,tFirst:11200}];
await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'وقت',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(msgs)}}]));localStorage.setItem('xm.cur','c1');`);
await p.reload({waitUntil:'load'}); await sleep(1400);
const out=await p.evaluate(()=>{
  return [...document.querySelectorAll('.msg-meta')].map(e=>{
    const cs=getComputedStyle(e);
    const span=e.querySelector('span')||e;
    const ss=getComputedStyle(span);
    return {outer:e.outerHTML, text:JSON.stringify(e.textContent), spanText:JSON.stringify(span.textContent),
      metaDir:cs.direction, metaBidi:cs.unicodeBidi, spanDir:ss.direction, spanBidi:ss.unicodeBidi,
      fs:ss.fontSize, parentDir:getComputedStyle(e.parentElement).direction,
      rect:(r=>({x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}))(e.getBoundingClientRect())};
  });
});
console.log(JSON.stringify(out,null,1));
const el=await p.$('.msg-meta');
if(el){ const box=await el.boundingBox(); await p.screenshot({path:'/tmp/final/meta.png', clip:{x:Math.max(0,box.x-8), y:Math.max(0,box.y-6), width:Math.min(200,box.width+40), height:box.height+12}}); }
await b.close();
})();
