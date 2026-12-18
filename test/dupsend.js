const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return new Promise(r=>setTimeout(()=>r(new Response(JSON.stringify({choices:[{message:{content:'رد'}}]}),{status:200,headers:{'content-type':'application/json'}})),400));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(800);
await p.evaluate(()=>localStorage.clear());
await p.reload({waitUntil:'load'}); await sleep(1200);
for(let i=0;i<20;i++){
  await p.evaluate((i)=>{const t=document.querySelector('#input'); t.value='رسالة '+i; t.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();}, i);
  await sleep(120);
}
await sleep(4000);
const st=await p.evaluate(()=>{
  const c=JSON.parse(localStorage.getItem('xm.chats'))[0];
  const counts={}; c.msgs.forEach(m=>{ if(m.r!=='ai'){ counts[m.c]=(counts[m.c]||0)+1; } });
  const dups=Object.entries(counts).filter(([k,v])=>v>1);
  return {total:c.msgs.length, user:Object.keys(counts).length, dups, sample:c.msgs.slice(0,6).map(m=>m.r+':'+m.c.slice(0,14))};
});
console.log(JSON.stringify(st,null,1));
await b.close();
})();
