const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const ANS=`# عنوان كبير
## عنوان فرعي
نص عادي فيه **عريض** و*مايل* وكود \`inline()\` و[رابط](https://example.com).

- نقطة أولى
- نقطة تانية

1. أول
2. تاني

\`\`\`js
const x = 1;
console.log(x);
\`\`\`

| الميزة | سريع | دقيق |
| --- | --- | --- |
| السرعة | ١.٢ ث | ٣.٤ ث |
| الجودة | كويسة | أعلى |

المساحة = $\\pi r^2$ والنسبة $\\frac{a}{b}$`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:${JSON.stringify(ANS)}}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security','--lang=ar-EG']});
for(const [w,h] of [[800,360],[360,640]]){
  const p=await b.newPage();
  await p.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<900,hasTouch:w<900});
  await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
  await p.goto(URL,{waitUntil:'load'}); await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1400);
  await p.evaluate(()=>window.__xm.send('وريني كل حاجة'));
  await sleep(6500);
  // screenshot with the code block in view
  await p.evaluate(()=>{const b=document.querySelector('.msg.ai .bubble'); if(b) b.scrollIntoView({block:'start'});});
  await sleep(400);
  await p.screenshot({path:`/tmp/final/vis-${w}x${h}-top.png`});
  // what is painted bottom-right
  const probe=await p.evaluate(()=>{
    const els=document.elementsFromPoint(window.innerWidth-30, window.innerHeight-90);
    return els.slice(0,6).map(e=>({tag:e.tagName,cls:String(e.className).slice(0,28),t:(e.textContent||'').trim().slice(0,30)}));
  });
  console.log(w+'x'+h, JSON.stringify(probe));
  await p.close();
}
await b.close();
})();
