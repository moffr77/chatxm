const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1000);
const out=await p.evaluate(()=>{
  const cases=['**عريض**','نص **عريض** نص','**bold**','__bold__','**عريض جدا**'];
  return cases.map(c=>({in:c, html: window.__xm.md(c)}));
});
console.log(JSON.stringify(out,null,1));
// and in a rendered bubble
await p.evaluate(()=>{
  const c=[{id:'c1',title:'ب',ts:Date.now(),model:'xm-smart',msgs:[{r:'user',c:'س',t:Date.now()-2000},{r:'ai',c:'رد فيه **عريض** و**كمان**',t:Date.now()-1000}]}];
  localStorage.setItem('xm.chats',JSON.stringify(c)); localStorage.setItem('xm.cur','c1');
});
await p.reload({waitUntil:'load'}); await sleep(1200);
const dom=await p.evaluate(()=>{const b=document.querySelector('.msg.ai .bubble'); return {html:b.innerHTML.slice(0,300), strong:b.querySelectorAll('strong').length, txt:b.innerText.slice(0,40)};});
console.log(JSON.stringify(dom,null,1));
await b.close();
})();
