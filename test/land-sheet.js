const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
for(const [w,h] of [[800,360],[360,640]]){
const p=await b.newPage();
await p.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<600,hasTouch:w<600});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1200);
const r={};
for(const v of ['settings','memory','about','files','chats','saved']){
  await p.evaluate((v)=>window.__xm.openSheet(v), v); await sleep(400);
  r[v]=await p.evaluate(()=>{
    const s=document.querySelector('#sheet'); const inner=s.querySelector('.sheet-view[data-view]:not([hidden])')||s;
    const rect=s.getBoundingClientRect(); const cs=getComputedStyle(s);
    const last=[...inner.querySelectorAll('button')].filter(b=>b.offsetParent).pop();
    const lr=last?last.getBoundingClientRect():null;
    return {sheetH:Math.round(rect.height), vpH:window.innerHeight, top:Math.round(rect.top), overflowY:cs.overflowY,
      lastBtnBottom: lr?Math.round(lr.bottom):null, lastBtnReachable: lr? lr.bottom<=window.innerHeight+1 : null, scrollH: s.scrollHeight, clientH: s.clientHeight};
  });
  await p.evaluate(()=>window.__xm.closeSheets()); await sleep(200);
}
await p.evaluate(()=>window.__xm.openSheet('settings')); await sleep(400);
await p.screenshot({path:`/tmp/final/sheet-${w}x${h}.png`});
console.log(w+'x'+h, JSON.stringify(r));
await p.close();
}
await b.close();
})();
