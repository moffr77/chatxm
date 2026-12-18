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
  for(const theme of ['dark','light']){
    const p=await b.newPage();
    await p.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<900,hasTouch:w<900});
    await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
    await p.evaluateOnNewDocument(`localStorage.setItem('xm.settings',JSON.stringify({server:'',name:'محمد',instr:'',tts:true,egy:true,model:'xm-smart',theme:'${theme}',ttsRate:1}));`);
    await p.goto(URL,{waitUntil:'load'}); await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1400);
    await p.evaluate(()=>window.__xm.send('وريني كل حاجة'));
    await sleep(6500);
    await p.evaluate(()=>{const t=document.querySelector('#toast');if(t)t.style.display='none';const c=document.querySelector('.composer-wrap');if(c)c.style.visibility='hidden';const j=document.querySelector('#jump-bar');if(j)j.style.display='none';});
    await p.evaluate(()=>{const m=document.querySelector('#msgs');if(m)m.scrollTop=0;});
    await sleep(300);
    await p.evaluate(()=>{
      const t=document.querySelector('#toast'); if(t) t.style.display='none';
      const j=document.querySelector('#jump-bar'); if(j) j.style.display='none';
      const c=document.querySelector('.composer-wrap'); if(c) c.style.display='none';
      const m=document.querySelector('#msgs'); if(m) m.scrollTop=0;
      document.body.style.zoom='0.55';
    });
    await sleep(400);
    await p.screenshot({path:`/tmp/final/bub-${w}x${h}-${theme}.png`});
    const m=await p.evaluate(()=>{const b=document.querySelector('.msg.ai .bubble');const r=b.getBoundingClientRect();return {h:Math.round(r.height),w:Math.round(r.width)};});
    console.log(w,h,theme,JSON.stringify(m));
    await p.close();
  }
}
await b.close();
})();
