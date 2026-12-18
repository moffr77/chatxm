const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`(function(){
  var of=window.fetch; var enc=new TextEncoder();
  window.fetch=function(u,o){
    var s=String(u);
    if(s.indexOf('/v1/chat/completions')<0) return of(u,o);
    var body={}; try{body=JSON.parse((o&&o.body)||'{}')}catch(e){}
    if(!body.stream) return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'x'}}]}),{status:200,headers:{'content-type':'application/json'}}));
    var words='دي جملة عربية بتتكتب كلمة كلمة عشان نقيس سرعة الرد والرسم على الشاشة عند المستخدم '.split(' ');
    var i=0;
    var st=new ReadableStream({start:function(c){
      var t=setInterval(function(){
        i++;
        if(i<=words.length){ c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"'+words[i-1]+' "}}]}\\n\\n')); }
        else { clearInterval(t); c.enqueue(enc.encode('data: [DONE]\\n\\n')); c.close(); }
      },12);
    }});
    return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));
  };
})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1200);
const res=await p.evaluate(async()=>{
  const t=document.querySelector('#input'); t.value='اكتبلي جملة طويلة'; t.dispatchEvent(new Event('input',{bubbles:true}));
  const t0=performance.now(); document.querySelector('#btn-send').click();
  const marks=[]; let last=0;
  for(let i=0;i<600;i++){
    const bs=[...document.querySelectorAll('.msg.ai .bubble')];
    const cur=bs.length?(bs[bs.length-1].innerText||'').length:0;
    if(cur!==last){ marks.push({t:Math.round(performance.now()-t0),len:cur}); last=cur; }
    const stop=document.querySelector('#btn-send.stop');
    if(!stop&&cur>0&&i>10) break;
    await new Promise(r=>setTimeout(r,6));
  }
  return {firstPaintMs:marks.length?marks[0].t:null,updates:marks.length,finalLen:last,first8:marks.slice(0,8),totalMs:Math.round(performance.now()-t0)};
});
console.log(JSON.stringify(res));
await b.close();
})();
