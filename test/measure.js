const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ANSWER='أهلاً بيك\n\n**القاهرة** مدينة ما بتنامش:\n\n1. اتمشى في وسط البلد\n2. اشرب شاي على النيل';
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
await p.evaluate((ANSWER)=>{window.fetch=function(){const enc=new TextEncoder();
 const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:ANSWER}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});
 return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};},ANSWER);
await p.evaluate(()=>window.__xm.send('اقترحلي حاجات'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(500);
const m=await p.evaluate(()=>{
  const row=document.querySelector('.msg-tools');
  const r=row.getBoundingClientRect();
  const kids=[...row.children].map(c=>{const b=c.getBoundingClientRect();return {t:c.textContent.trim(),w:+b.width.toFixed(1),clip:c.scrollWidth>c.clientWidth+1};});
  return {rowW:+r.width.toFixed(1), scrollW:row.scrollWidth, clientW:row.clientWidth, kids};
});
console.log(JSON.stringify(m,null,1));
await b.close();})();
