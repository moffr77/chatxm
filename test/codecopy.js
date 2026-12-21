const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.__copied=[];window.ChatXmNative={platform:()=>'android',copy:(t)=>{window.__copied.push(t);},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const REPLY='دي دالتين:\\n\\n```python\\ndef add(a, b):\\n    return a + b\\n```\\n\\nوتانية:\\n\\n```js\\nfunction sub(a,b){return a-b}\\n```\\n\\nجرّبهم.';
const MOCK=`(function(){var of=window.fetch;window.fetch=function(u,o){var s=String(u);if(s.indexOf('/v1/chat/completions')<0)return of(u,o);
 return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:${JSON.stringify(REPLY)}}}]}),{status:200,headers:{'content-type':'application/json'}}));};})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1300);
await p.evaluate(()=>{const t=document.querySelector('#input');t.value='اكتبلي دالتين';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();});
await sleep(1600);
const before=await p.evaluate(()=>({pres:document.querySelectorAll('.md pre').length, btns:document.querySelectorAll('.code-copy').length}));
const click=await p.evaluate(()=>{
  const b=document.querySelector('.code-copy'); if(!b) return 'no button';
  b.click(); return 'clicked';
});
await sleep(1600);
const after=await p.evaluate(()=>({copied:window.__copied.slice(), toast:(document.getElementById('toast')||{}).innerText||'', done:!!document.querySelector('.code-copy.done')}));
await p.screenshot({path:'/downloads/codecopy.png'});
console.log(JSON.stringify({before, click, after, errs},null,1));
await b.close();
})();
