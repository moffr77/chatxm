const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},savePdf:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
function mock(searchMode){ return `(function(){
  var real = window.fetch.bind(window);
  window.fetch = function(u, o){
    var s = String(u);
    if (s.indexOf('/v1/search') >= 0) {
      if ('${searchMode}' === 'hang') return new Promise(function(){});
      return new Promise(function(ok){ setTimeout(function(){ ok(new Response('{"results":[]}',{status:200,headers:{'content-type':'application/json'}})); }, 150); });
    }
    if (s.indexOf('/v1/chat/completions') < 0) return real(u, o);
    var enc = new TextEncoder();
    var stream = new ReadableStream({ start: function(c){
      setTimeout(function(){ c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"الدولار"}}]}\\n\\n')); }, 120);
      setTimeout(function(){ c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":" 54.22 جنيه"}}]}\\n\\ndata: [DONE]\\n\\n')); c.close(); }, 300);
    }});
    return Promise.resolve(new Response(stream, {status:200, headers:{'content-type':'event-stream'}}));
  };
})();`; }
async function run(mode){
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
  const p=await b.newPage();
  await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(BRIDGE);
  await p.evaluateOnNewDocument(mock(mode));
  await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(500);
  await p.evaluate(()=>{localStorage.clear();localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة',ts:Date.now(),msgs:[]}]));});
  await p.reload({waitUntil:'load'}); await sleep(1300);
  const t0=Date.now();
  await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='سعر الدولار النهاردة'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
  let first=0;
  for(let k=0;k<120;k++){
    const st=await p.evaluate(()=>{const ms=[...document.querySelectorAll('#msgs .msg.ai')]; const last=ms[ms.length-1]; return last?last.textContent.trim():'';});
    if(st.indexOf('54.22')>=0){ first=Date.now()-t0; break; }
    await sleep(50);
  }
  await b.close();
  return first;
}
(async()=>{
  const fast=await run('fast');
  const hang=await run('hang');
  console.log(JSON.stringify({searchFastMs:fast, searchHangingMs:hang}));
})();
