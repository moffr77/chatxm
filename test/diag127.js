const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const ANS=`# عنوان كبير
## عنوان فرعي
نص عادي فيه **عريض** و*مايل* و_مايل٢_ وكود \`inline()\` و[رابط](https://example.com).

\`\`\`js
const x = 1;
console.log(x);
\`\`\``;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:${JSON.stringify(ANS)}}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security','--lang=ar-EG']});
for(const [w,h] of [[800,360],[360,640]]){
  const p=await b.newPage();
  await p.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<900,hasTouch:w<900});
  await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
  await p.goto(URL,{waitUntil:'load'}); await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1400);
  await p.evaluate(()=>window.__xm.send('وريني كل حاجة'));
  await sleep(2500);
  const out=await p.evaluate(()=>{
    const bub=document.querySelector('.msg.ai .bubble');
    const pre=bub.querySelector('pre');
    const code=pre?pre.querySelector('code'):null;
    const cs=code?getComputedStyle(code):null;
    const em=bub.querySelectorAll('em').length;
    const strays=[];
    document.querySelectorAll('body *').forEach(e=>{
      if(e.children.length) return;
      const t=(e.textContent||'').trim();
      if(t && /رابط/.test(t) && !e.closest('.bubble')){
        const r=e.getBoundingClientRect();
        strays.push({tag:e.tagName,cls:String(e.className).slice(0,30),t:t.slice(0,40),x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),color:getComputedStyle(e).color});
      }
    });
    const para=bub.querySelector('.md p');
    return {emCount:em, paraHTML:para?para.innerHTML.slice(0,240):'',
      pre: pre?{text:(code?code.textContent:'').slice(0,60), preH:Math.round(pre.getBoundingClientRect().height), codeH:code?Math.round(code.getBoundingClientRect().height):null, fs:cs?cs.fontSize:null, color:cs?cs.color:null, vis:cs?cs.visibility:null, disp:cs?cs.display:null}:null,
      strays};
  });
  console.log(w+'x'+h, JSON.stringify(out).slice(0,1500));
  await p.close();
}
await b.close();
})();
