const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`(function(){var of=window.fetch;window.fetch=function(u,o){var s=String(u);if(s.indexOf('/v1/chat/completions')<0)return of(u,o);
 return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد قصير للتجربة'}}]}),{status:200,headers:{'content-type':'application/json'}}));};})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1300);
await p.evaluate(()=>{const t=document.querySelector('#input');t.value='سؤال للتجربة';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();});
await sleep(1400);
const out={};
out.default=await p.evaluate(()=>({attr:document.documentElement.getAttribute('data-font'), fs:getComputedStyle(document.querySelector('.msg.ai .bubble')).fontSize}));
await p.evaluate(()=>window.__xm.openSheet('settings')); await sleep(400);
out.buttons=await p.evaluate(()=>[...document.querySelectorAll('#font-size .seg-b')].map(b=>({t:b.textContent,on:b.classList.contains('on'),w:Math.round(b.getBoundingClientRect().width),h:Math.round(b.getBoundingClientRect().height)})));
for(const f of ['s','l','m']){
  await p.evaluate(f=>{const b=document.querySelector('#font-size .seg-b[data-font="'+f+'"]'); b.click();},f);
  await sleep(350);
  out['after_'+f]=await p.evaluate(()=>({attr:document.documentElement.getAttribute('data-font'), fs:getComputedStyle(document.querySelector('.msg.ai .bubble')).fontSize, saved:JSON.parse(localStorage.getItem('xm.settings')).font}));
}
await p.reload({waitUntil:'load'}); await sleep(1400);
out.persisted=await p.evaluate(()=>({attr:document.documentElement.getAttribute('data-font'), fs:getComputedStyle(document.querySelector('.msg.ai .bubble')).fontSize}));
await p.evaluate(()=>window.__xm.openSheet('settings')); await sleep(300);
await p.evaluate(()=>{const b=document.querySelector('#font-size .seg-b[data-font="l"]'); b.click();});
await sleep(300);
await p.screenshot({path:'/downloads/font-large.png'});
console.log(JSON.stringify({...out, errs},null,1));
await b.close();
})();
