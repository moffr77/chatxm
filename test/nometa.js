const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:360,height:640,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(800);
const msgs=[{r:'user',c:'سؤال تجريبي',t:Date.now()-60000},{r:'ai',c:'رد تجريبي قصير',t:Date.now()-50000,tFirst:2340},{r:'user',c:'تمام',t:Date.now()-20000},{r:'ai',c:'رد تاني',t:Date.now()-10000,tFirst:11200}];
await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'بدون وقت',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(msgs)}}]));localStorage.setItem('xm.cur','c1');`);
await p.reload({waitUntil:'load'}); await sleep(1400);
const n=await p.evaluate(()=>({meta:document.querySelectorAll('.msg-meta').length, txt:document.body.innerText.includes('ردّ في')}));
await p.screenshot({path:'/tmp/final/nometa.png'});
console.log(JSON.stringify(n));
await b.close();
})();
