const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد تجريبي'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const many=[]; for(let i=0;i<60;i++) many.push({r:i%2?'ai':'user',c:(i%2?'رد ':'سؤال ')+i+' '+'كلمة '.repeat(22),t:Date.now()-90000+i*100});
const res={};
for(const [w,h] of [[360,640],[800,360]]){
 for(const theme of ['dark','light']){
  const p=await b.newPage();
  await p.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<900,hasTouch:w<900});
  await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
  await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
  await p.evaluate(`localStorage.setItem('xm.theme','${theme}');localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة طويلة',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(many)}}]));localStorage.setItem('xm.cur','c1');`);
  await p.reload({waitUntil:'load'}); await sleep(1400);
  await p.evaluate(()=>{const m=document.querySelector('#msgs'); m.scrollTop=m.scrollHeight; m.dispatchEvent(new Event('scroll'));});
  await sleep(450);
  const atBottom=await p.evaluate(()=>{
    const wr=document.querySelector('.composer-wrap').getBoundingClientRect();
    return {pct:Math.round(wr.height/window.innerHeight*1000)/10, wrapH:Math.round(wr.height), vp:window.innerHeight,
      up:!document.querySelector('#to-start').hidden, down:!document.querySelector('#to-bottom').hidden};
  });
  if(theme==='dark') await p.screenshot({path:`/tmp/final/f-${w}x${h}-bottom.png`});
  await p.evaluate(()=>{const m=document.querySelector('#msgs'); m.scrollTop=Math.max(0,m.scrollHeight-1400); m.dispatchEvent(new Event('scroll'));});
  await sleep(450);
  const scrolled=await p.evaluate(()=>({up:!document.querySelector('#to-start').hidden, down:!document.querySelector('#to-bottom').hidden}));
  if(theme==='dark') await p.screenshot({path:`/tmp/final/f-${w}x${h}-scrolled.png`});
  res[w+'x'+h+' '+theme]={atBottom,scrolled};
  await p.close();
 }
}
console.log(JSON.stringify(res));
await b.close();
})();
