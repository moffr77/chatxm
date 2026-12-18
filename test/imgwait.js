const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`(function(){
  var of=window.fetch; window.__poll=0; window.__stages=[];
  function gray(){var c=document.createElement('canvas');c.width=64;c.height=64;var x=c.getContext('2d');x.fillStyle='#778';x.fillRect(0,0,64,64);return c.toDataURL('image/jpeg',0.9).split(',')[1];}
  window.fetch=function(u,o){
    var s=String(u);
    if(s.indexOf('/v1/images/generations')>=0) return Promise.resolve(new Response('{"error":"IMAGE_FAILED","detail":"quota"}',{status:502,headers:{'content-type':'application/json'}}));
    if(s.indexOf('/v1/chat/completions')>=0) return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'a poster'}}]}),{status:200,headers:{'content-type':'application/json'}}));
    if(s.indexOf('image.pollinations.ai')>=0){
      window.__poll++;
      if(window.__poll<=2) return Promise.resolve(new Response('{"error":"FREE_LIMIT","message":"1 image every 45 seconds per network. retry after 15s"}',{status:402,headers:{'content-type':'application/json'}}));
      return Promise.resolve(new Response(JSON.stringify({data:[{b64_json:gray()}]}),{status:200,headers:{'content-type':'application/json'}}));
    }
    return of(u,o);
  };
})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1200);
const t0=Date.now();
await p.evaluate(()=>{const t=document.querySelector('#input');t.value='ارسم بوستر مكتوب عليه "رمضان كريم"';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();});
let label='',ok=null;
for(let i=0;i<60;i++){
  await sleep(500);
  const st=await p.evaluate(()=>{
    const ph=[...document.querySelectorAll('.msg.ai .bubble')].pop();
    const img=[...document.querySelectorAll('.msg img')].pop();
    return {txt:ph?ph.innerText.trim():'',w:img?img.naturalWidth:0,white:(img?img.src.length:0)};
  });
  if(st.txt) label=st.txt;
  if(st.w){ok=st;break;}
}
console.log(JSON.stringify({ms:Date.now()-t0,pollCalls:await p.evaluate(()=>window.__poll),label,ok,err:await p.evaluate(()=>document.querySelector('#msgs').innerText.slice(-120))},null,1));
await b.close();
})();
