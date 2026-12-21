const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const PHRASE=process.env.PHRASE||'كل عام وأنت بخير يا محمد وعقبال سنين كتير';
const W=+(process.env.IW||512), H=+(process.env.IH||512);
const MOCK=`(function(){
  function img(){var c=document.createElement('canvas');c.width=${W};c.height=${H};var x=c.getContext('2d');
    var g=x.createLinearGradient(0,0,0,${H}); g.addColorStop(0,'#20303f'); g.addColorStop(1,'#8a5a3a');
    x.fillStyle=g;x.fillRect(0,0,${W},${H}); return c.toDataURL('image/jpeg',0.9).split(',')[1];}
  var of=window.fetch;
  window.fetch=function(u,o){
    var s=String(u);
    if(s.indexOf('/v1/images/generations')>=0) return Promise.resolve(new Response(JSON.stringify({data:[{b64_json:img()}],model:'workers-ai'}),{status:200,headers:{'content-type':'application/json'}}));
    if(s.indexOf('/v1/chat/completions')>=0) return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'a warm festive poster, soft light, no text'}}]}),{status:200,headers:{'content-type':'application/json'}}));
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
await p.evaluate(q=>{const t=document.querySelector('#input');t.value='ارسم بوستر مكتوب عليه "'+q+'"';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();},PHRASE);
let ok=null;
for(let i=0;i<20;i++){ await sleep(600); ok=await p.evaluate(()=>{const im=[...document.querySelectorAll('.msg img')].pop(); return im?{w:im.naturalWidth,h:im.naturalHeight,src:im.src}:null;}); if(ok) break; }
const data=ok?await p.evaluate(()=>{const i=[...document.querySelectorAll('.msg img')].pop();return i.src;}):'';
if(data.startsWith('data:')) fs.writeFileSync('/tmp/textimg2-out.jpg',Buffer.from(data.split(',')[1],'base64'));
const cap=await p.evaluate(()=>{const bs=[...document.querySelectorAll('.msg.ai .bubble')];return bs.length?bs[bs.length-1].innerText.slice(0,90):'';});
console.log(JSON.stringify({ok:!!ok,w:ok&&ok.w,h:ok&&ok.h,cap}));
await b.close();
})();
