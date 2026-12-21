const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},savePdf:()=>{},printHtml:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const COUNTER=`(function(){var si=window.localStorage.setItem.bind(window.localStorage);window.__w={n:0,bytes:0};window.localStorage.setItem=function(k,v){window.__w.n++;window.__w.bytes+=(v?v.length:0);return si(k,v);};})();`;
const MOCK=`(function(){
  var real=window.fetch.bind(window);
  window.fetch=function(u,o){
    var s=String(u);
    if(s.indexOf('/v1/chat/completions')<0) return real(u,o);
    var enc=new TextEncoder();
    var stream=new ReadableStream({start:function(c){
      for(var i=0;i<12;i++){ (function(i){ setTimeout(function(){ c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"كلمة رقم '+i+' "}}]}\\n\\n')); if(i===11){ c.enqueue(enc.encode('data: [DONE]\\n\\n')); c.close(); } }, 120*(i+1)); })(i); }
    }});
    return Promise.resolve(new Response(stream,{status:200,headers:{'content-type':'event-stream'}}));
  };
})();`;
async function run(stripDebounce){
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
  const p=await b.newPage();
  await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  if(stripDebounce){
    await p.setRequestInterception(true);
    p.on('request',async req=>{
      if(req.url().endsWith('/app.js')){
        let src=fs.readFileSync('/tmp/chatxm/assets/www/app.js','utf8');
        src=src.replace("if (k === 'xm.chats' && v === CHATS && busy) {","if (false) {");
        return req.respond({status:200,contentType:'application/javascript; charset=utf-8',body:src});
      }
      req.continue();
    });
  }
  await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK); await p.evaluateOnNewDocument(COUNTER);
  await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(500);
  const many=[]; for(let i=0;i<150;i++) many.push({r:i%2?'ai':'user',c:'رسالة رقم '+i+' في محادثة طويلة جدًا للاختبار'});
  await p.evaluate((many)=>{localStorage.clear();localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'طويلة',ts:Date.now(),msgs:many}]));},many);
  await p.reload({waitUntil:'load'}); await sleep(1500);
  await p.evaluate(()=>{window.__w={n:0,bytes:0};});
  await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='سؤال جديد'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
  await sleep(2600);
  const w=await p.evaluate(()=>window.__w);
  const rendered=await p.evaluate(()=>document.querySelectorAll('#msgs .msg').length);
  await b.close();
  return {writes:w.n, bytes:w.bytes, rendered};
}
(async()=>{
  const withDebounce=await run(false);
  const without=await run(true);
  console.log(JSON.stringify({withDebounce, without},null,1));
})();
