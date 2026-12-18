const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const BRIDGE=`window.__calls=[];window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.evaluateOnNewDocument(BRIDGE);
await p.goto(URL,{waitUntil:'load'});
await p.evaluate(()=>localStorage.clear());
await p.reload({waitUntil:'load'});
await sleep(1600);
const inp=await p.$('#img-input');
await inp.uploadFile('/tmp/chatxm/assets/www/img/mascot.jpg');
await sleep(2500);
await p.evaluate(()=>{document.querySelector('#input').value='إيه اللي في الصورة دي؟ قولي باختصار';document.querySelector('#input').dispatchEvent(new Event('input'));document.querySelector('#preview-send').click();});
for(let i=0;i<14;i++){
  await sleep(5000);
  const done=await p.evaluate(()=>{const m=[...document.querySelectorAll('#msgs .msg.ai')];const last=m[m.length-1];return last?last.innerText.replace(/\n/g,' ').slice(0,220):'';});
  if(done && done.length>8 && !/بفكر|بكتب/.test(done)){ console.log('REPLY:', done); break; }
  if(i===13) console.log('TIMEOUT last:', await p.evaluate(()=>document.body.innerText.slice(-300)));
}
await p.screenshot({path:'/tmp/final/vision126.png'});
console.log('errs',JSON.stringify(errs));
await b.close();
})();
