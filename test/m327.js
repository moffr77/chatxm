const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد تجريبي'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const many=[]; for(let i=0;i<60;i++) many.push({r:i%2?'ai':'user',c:(i%2?'رد ':'سؤال ')+i+' '+'كلمة '.repeat(25),t:Date.now()-50000+i*100});
for(const [w,h] of [[360,640],[800,360]]){
  const p=await b.newPage();
  await p.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<900,hasTouch:w<900});
  await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
  await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
  await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'طويلة',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(many)}}]));localStorage.setItem('xm.cur','c1');`);
  await p.reload({waitUntil:'load'}); await sleep(1500);
  await p.evaluate(()=>{const m=document.querySelector('#msgs'); m.scrollTop=m.scrollHeight; m.dispatchEvent(new Event('scroll'));});
  await sleep(500);
  const m=await p.evaluate(()=>{
    const r=s=>{const e=document.querySelector(s); const b=e.getBoundingClientRect(); return Math.round(b.height);};
    const wrapH=r('.composer-wrap');
    return {wrapH, vp:window.innerHeight, pct:Math.round(wrapH/window.innerHeight*1000)/10, composer:r('#composer'), ta:r('#input'), send:r('#btn-send'), attach:r('#btn-attach'),
      up:!document.querySelector('#to-start').hidden, down:!document.querySelector('#to-bottom').hidden,
      msgsH:r('#msgs')};
  });
  await p.screenshot({path:`/tmp/final/c-${w}x${h}.png`});
  console.log(w+'x'+h, JSON.stringify(m));
  await p.close();
}
await b.close();
})();
