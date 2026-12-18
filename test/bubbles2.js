const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const long='ده رد طويل شوية عشان نشوف إن البابل الطويل لسه بياخد العرض كله. النقطة الأولى: التنسيق شغال. النقطة التانية: العربي بيلف صح.';
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
for(const [w,h] of [[360,640],[800,360]]){
const p=await b.newPage();
await p.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<900,hasTouch:w<900});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(800);
const msgs=[{r:'ai',c:'رد قصير',t:Date.now()-50000},{r:'user',c:'اشرحلي',t:Date.now()-40000},{r:'ai',c:long,t:Date.now()-30000}];
await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'عرض',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(msgs)}}]));localStorage.setItem('xm.cur','c1');`);
await p.reload({waitUntil:'load'}); await sleep(1400);
const m=await p.evaluate(()=>{
  const out=[];
  document.querySelectorAll('.msg.ai').forEach(m=>{
    const b=m.querySelector('.bubble').getBoundingClientRect();
    const t=m.querySelector('.msg-tools').getBoundingClientRect();
    out.push({text:(m.querySelector('.bubble').innerText||'').slice(0,12), x:Math.round(b.x), w:Math.round(b.width), toolsX:Math.round(t.x), toolsW:Math.round(t.width), vw:window.innerWidth});
  });
  return out;
});
await p.screenshot({path:`/tmp/final/bub2-${w}x${h}.png`});
console.log(w+'x'+h, JSON.stringify(m));
await p.close();
}
await b.close();
})();
