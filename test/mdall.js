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
const out={};
for(const [w,h] of [[800,360],[360,640],[412,915],[1366,768]]){
  for(const theme of ['dark','light']){
    const p=await b.newPage();
    await p.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<900,hasTouch:w<900});
    await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
    await p.evaluateOnNewDocument(`localStorage.setItem('xm.settings',JSON.stringify({server:'',name:'محمد',instr:'',tts:true,egy:true,model:'xm-smart',theme:'${theme}',ttsRate:1}));`);
    await p.goto(URL,{waitUntil:'load'}); await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1400);
    await p.evaluate(()=>window.__xm.send('وريني كل حاجة'));
    await sleep(1800);
    const info=await p.evaluate(()=>{
      const rows=[...document.querySelectorAll('.tbl-flat-row')].map(r=>Math.round(r.getBoundingClientRect().height));
      const els=[...document.querySelectorAll('.bubble *')].filter(e=>{const r=e.getBoundingClientRect();return r.height>120 && !e.closest('pre');}).map(e=>e.tagName+'.'+String(e.className).slice(0,20)+':'+Math.round(e.getBoundingClientRect().height));
      return {tables:document.querySelectorAll('.bubble table').length, flatRows:rows, pre:document.querySelectorAll('.bubble pre').length,
        bold:document.querySelectorAll('.bubble b').length, li:document.querySelectorAll('.bubble li').length, big:els.slice(0,4),
        ovf:document.documentElement.scrollWidth>window.innerWidth+1};
    });
    out[`${w}x${h}-${theme}`]=info;
    await p.screenshot({path:`/tmp/final/md-${w}x${h}-${theme}.png`});
    await p.close();
  }
}
console.log(JSON.stringify(out,null,1));
await b.close();
})();
