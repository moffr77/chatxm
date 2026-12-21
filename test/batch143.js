const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},savePdf:()=>{},printHtml:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`(function(){
  var real=window.fetch.bind(window); window.__desc=0;
  window.fetch=function(u,o){
    var s=String(u);
    if(s.indexOf('/v1/chat/completions')<0) return real(u,o);
    var body={}; try{ body=JSON.parse(o.body||'{}'); }catch(e){}
    var hasImg=false; (body.messages||[]).forEach(function(m){ if(Array.isArray(m.content)) hasImg=true; });
    if(hasImg){
      window.__desc++;
      return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'صورة فيها لوحة إعلانات زرقاء مكتوب عليها «عروض الصيف» في شارع واسع.'}}]}),{status:200,headers:{'content-type':'application/json'}}));
    }
    var enc=new TextEncoder();
    var stream=new ReadableStream({start:function(c){
      setTimeout(function(){ c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"تمام"}}]}\\n\\n')); },150);
      setTimeout(function(){ c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"، شفت الصورة."}}]}\\n\\ndata: [DONE]\\n\\n')); c.close(); },400);
    }});
    return Promise.resolve(new Response(stream,{status:200,headers:{'content-type':'event-stream'}}));
  };
})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(600);
await p.evaluate(()=>{localStorage.clear();localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة',ts:Date.now(),msgs:[{r:'user',c:'شوف الصورة دي'},{r:'ai',c:'تمام، شفتها.'}]}]));});
await p.reload({waitUntil:'load'}); await sleep(1400);
const R={};
// 1) new chat: keyboard + fab
R.fabHiddenEmpty = await p.evaluate(()=>{const f=document.querySelector('#btn-newfab'); return !f.classList.contains('on');});
R.fabOn = await p.evaluate(()=>document.querySelector('#btn-newfab').classList.contains('on'));
const chatsBefore = await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).length);
await p.keyboard.down('Control'); await p.keyboard.down('Shift'); await p.keyboard.press('KeyN'); await p.keyboard.up('Shift'); await p.keyboard.up('Control');
await sleep(500);
R.afterShortcut = await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')).length);
R.chatsBefore = chatsBefore;
// 2) typing line during generation
await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='اختبار الكتابة'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
await sleep(250);
R.typingDuring = await p.evaluate(()=>!document.querySelector('#typing-line').hidden);
await sleep(1200);
R.typingAfter = await p.evaluate(()=>!document.querySelector('#typing-line').hidden);
// 3) image description + search
await p.evaluate(()=>{
  const c=JSON.parse(localStorage.getItem('xm.chats'));
  c[0].msgs.push({r:'user',c:'',img:'data:image/jpeg;base64,/9j/4AAQ',desc:'صورة فيها لوحة إعلانات زرقاء مكتوب عليها «عروض الصيف» في شارع واسع.'});
  localStorage.setItem('xm.chats',JSON.stringify(c));
});
await p.reload({waitUntil:'load'}); await sleep(1400);
R.caption = await p.evaluate(()=>{const d=document.querySelector('.img-desc'); return d?d.textContent.slice(0,40):null;});
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(200);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="find"]').click()); await sleep(300);
await p.evaluate(()=>{const i=document.getElementById('find-input'); i.value='عروض الصيف'; i.dispatchEvent(new Event('input',{bubbles:true}));}); await sleep(400);
R.findImage = await p.evaluate(()=>({count:document.getElementById('find-count').textContent, hits:document.querySelectorAll('.msg.hit').length}));
await p.evaluate(()=>document.getElementById('find-scope').click()); await sleep(500);
R.findImageAll = await p.evaluate(()=>({count:document.getElementById('find-count').textContent, rows:document.querySelectorAll('.fr-item').length}));
// 4) save debounce during streaming
R.saveCount = await p.evaluate(()=>window.__saves||null);
R.errs=errs;
console.log(JSON.stringify(R,null,1));
await b.close();
})();
