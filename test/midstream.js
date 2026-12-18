const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`(function(){
  window.__seq=[];
  var of=window.fetch;
  var enc=new TextEncoder();
  window.fetch=function(u,o){
    var s=String(u);
    var isChat=s.indexOf('/v1/chat/completions')>=0;
    var isPoll=s.indexOf('pollinations.ai/openai')>=0;
    if(!isChat&&!isPoll) return of(u,o);
    var body={}; try{body=JSON.parse((o&&o.body)||'{}')}catch(e){}
    var n=window.__seq.length+1;
    window.__seq.push((isPoll?'poll':'srv')+(body.stream?'-stream':'-plain'));
    if(isPoll) return Promise.resolve(new Response('{"error":"upstream"}',{status:500,headers:{'content-type':'application/json'}}));
    if(!body.stream&&n<=2) return Promise.resolve(new Response('{"error":"upstream"}',{status:500,headers:{'content-type':'application/json'}}));
    if(body.stream&&n<=2){
      var i=0;
      var st=new ReadableStream({start:function(c){
        var t=setInterval(function(){
          i++;
          if(i<=5){ c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"جزء'+i+' "}}]}\\n\\n')); }
          else { clearInterval(t); try{c.error(new Error('line dropped'))}catch(e){} }
        },40);
      }});
      return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));
    }
    if(body.stream){
      var parts=['الرد ','الكامل ','بعد ','المحاولة'];
      var k=0;
      var st2=new ReadableStream({start:function(c){
        var t=setInterval(function(){
          k++;
          if(k<=parts.length){ c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"'+parts[k-1]+'"}}]}\\n\\n')); }
          else { clearInterval(t); c.enqueue(enc.encode('data: [DONE]\\n\\n')); c.close(); }
        },30);
      }});
      return Promise.resolve(new Response(st2,{status:200,headers:{'content-type':'text/event-stream'}}));
    }
    return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'الرد الكامل بعد المحاولة'}}]}),{status:200,headers:{'content-type':'application/json'}}));
  };
})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1200);
await p.evaluate(()=>{const t=document.querySelector('#input');t.value='اشرحلي فكرة المشروع بسرعة';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();});
await sleep(7000);
const res=await p.evaluate(()=>{
  const c=JSON.parse(localStorage.getItem('xm.chats'))[0];
  const domText=document.querySelector('#msgs').innerText;
  return {
    calls:window.__seq,
    stored:c.msgs.map(m=>m.r+':'+String(m.c).slice(0,30)),
    userCount:c.msgs.filter(m=>m.r==='user').length,
    fullInDom:(domText.match(/الرد الكامل/g)||[]).length,
    partialInDom:(domText.match(/جزء1/g)||[]).length,
    errInDom:/اتقطع|واقعة|مشكلة/.test(domText)
  };
});
console.log(JSON.stringify(res,null,1));
await b.close();
})();
