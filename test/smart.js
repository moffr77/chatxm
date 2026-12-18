const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`window.__reqs=[];
const of=window.fetch;
window.fetch=function(u,o){const s=String(u);
  if(s.includes('/v1/chat/completions')){
    let b={}; try{b=JSON.parse(o.body||'{}')}catch(e){}
    window.__reqs.push({model:b.model, sys:(b.messages&&b.messages[0]&&b.messages[0].content||'').slice(0,80), n:(b.messages||[]).length});
    const sys=(b.messages&&b.messages[0]&&b.messages[0].content)||'';
    let content='رد تجريبي قصير.';
    if(sys.includes('استخرج')) content='{"facts":[{"k":"الاسم","v":"محمد"},{"k":"الشغل","v":"مطور تطبيقات"}]}';
    return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:content}}]}),{status:200,headers:{'content-type':'application/json'}}));
  }
  return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,160)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,160));});
await p.evaluateOnNewDocument(BRIDGE);await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.evaluate(()=>localStorage.clear());await p.reload({waitUntil:'load'});await sleep(1800);
const R={};
await p.evaluate(()=>window.__xm.send('مرحبا'));
await sleep(1500);
await p.evaluate(()=>window.__xm.send('اشرح لي بالتفصيل الفرق بين التشفير المتماثل وغير المتماثل، وقارن بينهم في الأداء والأمان، وكمان اكتب مثال كود بايثون يوضح الفرق'));
await sleep(2000);
R.models=await p.evaluate(()=>window.__reqs.map(r=>r.model));
const before=await p.evaluate(()=>window.__reqs.length);
await p.evaluate(()=>window.__xm.send('مرحبا'));
await sleep(1500);
R.cache={reqsBefore:before, reqsAfter:await p.evaluate(()=>window.__reqs.length), msgs:await p.evaluate(()=>[...document.querySelectorAll('#msgs .msg')].map(m=>m.className))};
await p.evaluate(()=>window.__xm.send('اسمي محمد وبشتغل مطور تطبيقات'));
await sleep(2500);
R.facts=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.facts')||'[]'));
await p.evaluate(()=>{document.querySelector('#btn-menu').click();});
await sleep(400);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="memory"]').click());
await sleep(600);
R.sheet=await p.evaluate(()=>({rows:document.querySelectorAll('#mem-facts .fact').length, texts:[...document.querySelectorAll('#mem-facts .fact')].map(x=>x.innerText.replace(/\n/g,' | '))}));
await p.screenshot({path:'/tmp/final/h01-memory.png'});
R.sysHasFacts=await p.evaluate(()=>{const r=window.__reqs.slice().reverse().find(x=>x.sys.includes('Chat Xm')); return r?r.sys.slice(0,50):''});
R.errs=errs;
console.log(JSON.stringify(R,null,1));
await b.close();})();
