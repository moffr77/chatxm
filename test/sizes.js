const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد تجريبي فيه **عريض** وجدول:\\n\\n| أ | ب |\\n| --- | --- |\\n| ١ | ٢ |'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
for (const w of [360,800]) {
  const p=await b.newPage();await p.setViewport({width:w,height:800,deviceScaleFactor:2,isMobile:w<500,hasTouch:true});
  const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
  await p.evaluateOnNewDocument(MOCK);
  await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
  await p.evaluate(()=>localStorage.clear());await p.reload({waitUntil:'load'});await sleep(1700);
  await p.evaluate(()=>window.__xm.send('وريني جدول'));
  await sleep(2000);
  await p.screenshot({path:'/tmp/final/s'+w+'.png'});
  const m=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth>window.innerWidth+1, table:document.querySelectorAll('.bubble table').length}));
  console.log(w, JSON.stringify(m), errs.length?errs:'');
  await p.close();
}
await b.close();})();
