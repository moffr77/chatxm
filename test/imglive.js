const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const PROMPTS=process.env.PROMPTS?JSON.parse(process.env.PROMPTS):['ارسم قطة بتاكل بيتزا','ارسم بوستر مكتوب عليه "رمضان كريم"'];
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const logs=[]; p.on('console',m=>{const t=m.text(); if(/image|IMAGE|poll|worker/i.test(t)) logs.push(t.slice(0,120));});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1300);
const out=[];
for(let k=0;k<PROMPTS.length;k++){
  const before=await p.evaluate(()=>document.querySelectorAll('.msg img').length);
  const t0=Date.now();
  await p.evaluate(q=>{const t=document.querySelector('#input');t.value=q;t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();},PROMPTS[k]);
  let info=null;
  for(let i=0;i<100;i++){
    await sleep(1000);
    info=await p.evaluate((n)=>{
      const imgs=[...document.querySelectorAll('.msg img')];
      const bs=[...document.querySelectorAll('.msg.ai .bubble')];
      if(imgs.length<=n) return {wait:true,cap:(bs[bs.length-1]||{}).innerText||''};
      const im=imgs[imgs.length-1];
      return {w:im.naturalWidth,h:im.naturalHeight,src:im.src.slice(0,24),len:im.src.length,cap:(bs[bs.length-1]||{}).innerText||''};
    },before);
    if(info&&info.w) break;
  }
  const ms=Date.now()-t0;
  if(info&&String(info.src).startsWith('data:image')){
    const data=await p.evaluate(()=>{const i=[...document.querySelectorAll('.msg img')].pop();return i?i.src:'';});
    fs.writeFileSync('/tmp/imglive-'+(k+1)+'.jpg',Buffer.from(data.split(',')[1],'base64'));
  }
  out.push({prompt:PROMPTS[k],ms,...info});
  await sleep(1200);
}
await p.screenshot({path:'/tmp/imglive-screen.png'});
console.log(JSON.stringify({out,logs:logs.slice(-8)},null,1));
await b.close();
})();
