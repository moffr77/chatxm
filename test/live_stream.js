const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1000);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1100);
const res=await p.evaluate(async()=>{
  const t=document.querySelector('#input'); t.value='اشرحلي الفرق بين النهر والبحر في 3 سطور'; t.dispatchEvent(new Event('input',{bubbles:true}));
  const t0=performance.now(); document.querySelector('#btn-send').click();
  const marks=[]; let last=0;
  for(let i=0;i<400;i++){
    const bs=[...document.querySelectorAll('.msg.ai .bubble')];
    const cur=bs.length? (bs[bs.length-1].innerText||'').length : 0;
    if(cur!==last){ marks.push({t:Math.round(performance.now()-t0), len:cur}); last=cur; }
    const stop=document.querySelector('#btn-send.stop');
    if(!stop && cur>0 && i>4) break;
    await new Promise(r=>setTimeout(r,25));
  }
  const finalMs=Math.round(performance.now()-t0);
  return {firstPaintMs: marks.length?marks[0].t:null, firstChars: marks.length?marks[0].len:0, updates:marks.length, finalMs, finalLen:last, sample:marks.slice(0,5)};
});
console.log(JSON.stringify(res));
await b.close();
})();
