const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:360,height:640,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(800);
const msgs=[{r:'user',c:'رسالة أولى',t:Date.now()-3600000},{r:'ai',c:'رد أول',t:Date.now()-3500000},{r:'user',c:'رسالة تانية',t:Date.now()-60000}];
await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'وقت',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(msgs)}}]));localStorage.setItem('xm.cur','c1');`);
await p.reload({waitUntil:'load'}); await sleep(1400);
const out=await p.evaluate(()=>{
  const res=[];
  document.querySelectorAll('.msg').forEach(m=>{
    const cands=[...m.querySelectorAll('*')].filter(e=>/\d|:|٠|١|٢|٣|٤|٥|٦|٧|٨|٩/.test(e.textContent||'') && e.children.length===0);
    const t=cands.find(e=>/:/.test(e.textContent||''))||cands[0];
    if(t){ const cs=getComputedStyle(t); res.push({cls:t.className||t.tagName, text:JSON.stringify(t.textContent), dir:cs.direction, bidi:cs.unicodeBidi, html:t.outerHTML.slice(0,160)}); }
  });
  return res;
});
console.log(JSON.stringify(out,null,1));
await p.screenshot({path:'/tmp/final/time1.png'});
await b.close();
})();
