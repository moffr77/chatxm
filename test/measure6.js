const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const ANS="أهلاً! دي إجابة.\n\n**أولًا**\n- نقطة\n\n```js\nconsole.log(1)\n```";
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:${JSON.stringify(ANS)}}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
const SETUP=`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'م',ts:Date.now(),model:'xm-smart',msgs:[{r:'user',c:'سؤال',t:Date.now()},{r:'ai',c:${JSON.stringify(ANS)},t:Date.now(),tFirst:900}]}]));localStorage.setItem('xm.cur','c1');`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
for(const [w,h] of [[1366,768],[800,360],[360,640]]){
  const p=await b.newPage();
  await p.setViewport({width:w,height:h,deviceScaleFactor:1,isMobile:w<600,hasTouch:w<600});
  await p.evaluateOnNewDocument(MOCK); await p.evaluateOnNewDocument(SETUP);
  await p.goto(URL,{waitUntil:'load'}); await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1600);
  const m=await p.evaluate(()=>{
    const g=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.round(r.x),w:Math.round(r.width),y:Math.round(r.y),h:Math.round(r.height)};};
    return {vp:[innerWidth,innerHeight],msgs:g('#msgs'),tools:g('.msg-tools'),jump:g('.jump-bar'),composer:g('.composer-wrap'),header:g('.chat-header'),scrollW:document.documentElement.scrollWidth};
  });
  console.log(JSON.stringify(m));
  await p.close();
}
await b.close();
})();
