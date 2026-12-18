const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const ANS="رد عادي";
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'${ANS}'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security','--lang=ar-EG']});
const many=[]; for(let i=0;i<60;i++) many.push({r:i%2?'ai':'user',c:(i%2?'رد ':'سؤال ')+i+' '+'كلمة '.repeat(25),t:Date.now()-50000+i*100});
for(const [w,h] of [[360,640],[800,360]]){
  const p=await b.newPage();
  await p.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<900,hasTouch:w<900});
  await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
  await p.goto(URL,{waitUntil:'load'}); await p.evaluate(()=>localStorage.clear());
  await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'طويلة',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(many)}}]));localStorage.setItem('xm.cur','c1');`);
  await p.reload({waitUntil:'load'}); await sleep(1600);
  await p.evaluate(()=>{const m=document.querySelector('#msgs'); m.scrollTop=m.scrollHeight; m.dispatchEvent(new Event('scroll'));});
  await sleep(600);
  const atBottom=await p.evaluate(()=>({
    barHidden:document.querySelector('#jump-bar').hidden,
    up:!document.querySelector('#to-start').hidden,
    down:!document.querySelector('#to-bottom').hidden,
    composerH:Math.round(document.querySelector('.composer-wrap').getBoundingClientRect().height),
    vpH:window.innerHeight,
    pct:Math.round(document.querySelector('.composer-wrap').getBoundingClientRect().height/window.innerHeight*1000)/10,
    actionsInside:!!document.querySelector('#composer #composer-actions'),
    btnW:Math.round(document.querySelector('#btn-attach').getBoundingClientRect().width)
  }));
  await p.evaluate(()=>{const m=document.querySelector('#msgs'); m.scrollTop=0; m.dispatchEvent(new Event('scroll'));});
  await sleep(600);
  const atTop=await p.evaluate(()=>({up:!document.querySelector('#to-start').hidden, down:!document.querySelector('#to-bottom').hidden}));
  await p.screenshot({path:`/tmp/final/h-${w}x${h}.png`});
  console.log(w+'x'+h, JSON.stringify({atBottom,atTop}));
  await p.close();
}
await b.close();
})();
