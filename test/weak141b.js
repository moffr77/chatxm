const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},savePdf:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`(function(){
  var real = window.fetch.bind(window);
  window.__calls = 0;
  window.fetch = function(u, o){
    var s = String(u);
    if (s.indexOf('/v1/search') >= 0) { window.__searchCalls=(window.__searchCalls||0)+1; return new Promise(function(){ }); }
    if (s.indexOf('/v1/chat/completions') < 0) return real(u, o);
    window.__calls++;
    if (window.__calls === 1) return Promise.reject(new TypeError('Failed to fetch'));
    var enc = new TextEncoder();
    var stream = new ReadableStream({
      start: function(c){
        setTimeout(function(){
          c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"الدولار"}}]}\\n\\n'));
          setTimeout(function(){
            c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":" 54.22 جنيه النهاردة"}}]}\\n\\ndata: [DONE]\\n\\n'));
            c.close();
          }, 300);
        }, 1200);
      }
    });
    return Promise.resolve(new Response(stream, {status:200, headers:{'content-type':'text/event-stream'}}));
  };
})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE);
await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(600);
await p.evaluate(()=>{localStorage.clear();localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة',ts:Date.now(),msgs:[]}]));});
await p.reload({waitUntil:'load'}); await sleep(1400);
const t0=Date.now();
await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='سعر الدولار النهاردة'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
let first=0, full=0;
for(let k=0;k<80;k++){
  const st=await p.evaluate(()=>{const ms=[...document.querySelectorAll('#msgs .msg')]; const last=ms[ms.length-1]; return last?last.textContent.replace(/\s+/g,' ').trim():'';});
  if(!first && st.indexOf('الدولار')>=0 && st.indexOf('سعر الدولار النهاردة')<0) first=Date.now()-t0;
  if(st.indexOf('54.22')>=0){ full=Date.now()-t0; break; }
  await sleep(100);
}
const R={calls:await p.evaluate(()=>window.__calls), firstPaintMs:first, fullMs:full, last:await p.evaluate(()=>{const ms=[...document.querySelectorAll('#msgs .msg')]; const last=ms[ms.length-1]; return last?last.textContent.replace(/\s+/g,' ').trim().slice(0,80):'';}), errs};
console.log(JSON.stringify(R,null,1));
await b.close();
})();
