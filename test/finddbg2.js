const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(800);
await p.evaluate(()=>{localStorage.clear();localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'t',ts:Date.now(),msgs:[{r:'user',c:'سعر الدولار النهاردة كام؟'},{r:'ai',c:'الدولار استقر عند 54.22 جنيه.'}]}]));});
await p.reload({waitUntil:'load'}); await sleep(1500);
console.log(await p.evaluate(()=>{
  const inp=document.getElementById('find-input');
  return {hasOninput: typeof inp.oninput, msgs:document.querySelectorAll('#msgs .msg').length, d0:(document.querySelector('#msgs .msg')||{}).outerHTML ? document.querySelector('#msgs .msg').getAttribute('data-i') : null};
}));
await p.evaluate(()=>{document.querySelector('#btn-menu').click();}); await sleep(200);
await p.evaluate(()=>{document.querySelector('.menu-item[data-act="find"]').click();}); await sleep(200);
console.log(await p.evaluate(()=>{
  const inp=document.getElementById('find-input');
  inp.value='54.22'; inp.dispatchEvent(new Event('input',{bubbles:true}));
  return {count:document.getElementById('find-count').textContent, hits:document.querySelectorAll('.msg.hit').length, hasOninput: typeof inp.oninput};
}));
console.log('errs',errs);
await b.close();
})();
