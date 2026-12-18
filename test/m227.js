const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
for(const [w,h] of [[360,640],[800,360]]){
  const p=await b.newPage();
  await p.setViewport({width:w,height:h,deviceScaleFactor:1,isMobile:w<900,hasTouch:w<900});
  await p.evaluateOnNewDocument(BRIDGE);
  await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1000);
  const m=await p.evaluate(()=>{
    const out={};
    const dump=(sel)=>{const e=document.querySelector(sel); if(!e) return null; return [...e.children].map(c=>{const r=c.getBoundingClientRect();const cs=getComputedStyle(c);return {tag:c.tagName+'.'+(c.className||'')+'#'+(c.id||''),h:Math.round(r.height),w:Math.round(r.width),disp:cs.display,hidden:c.hidden,mb:cs.marginBottom,mt:cs.marginTop};});};
    out.composerKids=dump('#composer'); out.wrapKids=dump('.composer-wrap');
    return out;
  });
  console.log(w+'x'+h, JSON.stringify(m));
  await p.close();
}
await b.close();
})();
