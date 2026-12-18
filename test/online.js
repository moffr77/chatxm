const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`(function(){
  window.__off=true; window.__seq=[];
  var of=window.fetch;
  window.fetch=function(u,o){
    var s=String(u);
    if(s.indexOf('/v1/chat/completions')<0&&s.indexOf('pollinations.ai/openai')<0) return of(u,o);
    window.__seq.push(s.indexOf('pollinations')>=0?'poll':'srv');
    if(window.__off) return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'الرد بعد رجوع الشبكة'}}]}),{status:200,headers:{'content-type':'application/json'}}));
  };
})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1200);
await p.evaluate(()=>{const t=document.querySelector('#input');t.value='سؤال والشبكة مقطوعة';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();});
await sleep(3500);
const off=await p.evaluate(()=>{
  const c=JSON.parse(localStorage.getItem('xm.chats'))[0];
  return {calls:window.__seq.slice(),userCount:c.msgs.filter(m=>m.r==='user').length,msgs:c.msgs.map(m=>m.r+':'+String(m.c).slice(0,28)),dom:document.querySelector('#msgs').innerText.replace(/\\n+/g,' | ').slice(0,160)};
});
await p.evaluate(()=>{window.__off=false; window.dispatchEvent(new Event('online'));});
await sleep(5000);
const on=await p.evaluate(()=>{
  const c=JSON.parse(localStorage.getItem('xm.chats'))[0];
  const dom=document.querySelector('#msgs').innerText;
  return {calls:window.__seq.slice(),userCount:c.msgs.filter(m=>m.r==='user').length,msgs:c.msgs.map(m=>m.r+':'+String(m.c).slice(0,28)),errBubbles:document.querySelectorAll('.msg.err').length,answerInDom:(dom.match(/الرد بعد رجوع الشبكة/g)||[]).length};
});
console.log(JSON.stringify({off,on},null,1));
await b.close();
})();
