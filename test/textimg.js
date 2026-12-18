const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`(function(){
  function gray(){
    var c=document.createElement('canvas');c.width=512;c.height=512;
    var x=c.getContext('2d');x.fillStyle='#6b7a8f';x.fillRect(0,0,512,512);
    return c.toDataURL('image/jpeg',0.9).split(',')[1];
  }
  window.__imgCalls=[];
  var of=window.fetch;
  window.fetch=function(u,o){
    var s=String(u);
    if(s.indexOf('/v1/images/generations')>=0){
      window.__imgCalls.push(JSON.parse((o&&o.body)||'{}').prompt);
      return Promise.resolve(new Response(JSON.stringify({data:[{b64_json:gray()}],model:'workers-ai'}),{status:200,headers:{'content-type':'application/json'}}));
    }
    if(s.indexOf('/v1/chat/completions')>=0){
      return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'a poster, warm light, no text'}}]}),{status:200,headers:{'content-type':'application/json'}}));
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
await p.evaluate(()=>{const t=document.querySelector('#input');t.value='ارسم بوستر مكتوب عليه "رمضان كريم"';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();});
await sleep(4500);
const res=await p.evaluate(()=>{
  const imgs=[...document.querySelectorAll('.msg img')];
  const cap=[...document.querySelectorAll('.msg.ai .bubble')].map(b=>b.innerText.trim()).filter(Boolean);
  const last=imgs[imgs.length-1];
  if(!last) return {imgs:0,cap:cap.slice(-2),sentPrompts:window.__imgCalls};
  return new Promise(r=>{
    const im=new Image();
    im.onload=function(){
      const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
      const x=c.getContext('2d');x.drawImage(im,0,0);
      const band=x.getImageData(0,Math.round(im.naturalHeight*0.6),im.naturalWidth,Math.round(im.naturalHeight*0.4)).data;
      let white=0,dark=0;
      for(let i=0;i<band.length;i+=4){ if(band[i]>235&&band[i+1]>235&&band[i+2]>235) white++; if(band[i]<40&&band[i+1]<40&&band[i+2]<40) dark++; }
      r({imgs:imgs.length,w:im.naturalWidth,h:im.naturalHeight,whitePx:white,scrimPx:dark,cap:cap.slice(-2),sentPrompts:window.__imgCalls,src:last.src.slice(0,30)});
    };
    im.onerror=function(){r({imgs:imgs.length,err:'decode'})};
    im.src=last.src;
  });
});
console.log(JSON.stringify(res,null,1));
const shot=await p.screenshot({fullPage:false});
fs.writeFileSync('/tmp/textimg-shot.png',shot);
if(res.imgs){
  const data=await p.evaluate(()=>{const i=[...document.querySelectorAll('.msg img')].pop();return i?i.src:'';});
  if(data.startsWith('data:')) fs.writeFileSync('/tmp/textimg-out.jpg',Buffer.from(data.split(',')[1],'base64'));
}
await b.close();
})();
