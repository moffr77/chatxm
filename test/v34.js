const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file://'+process.env.HOME+'/chatxm/assets/www/index.html';
const out={};
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.goto(URL,{waitUntil:'domcontentloaded'}); await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000}); await sleep(300);
const ANSWER='## عنوان\n\n**نقطة أولى**\n\n- بند أول\n- بند تاني\n\n`كود` عادي';
await p.evaluate((A)=>{window.fetch=function(){const enc=new TextEncoder();const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:A}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};},ANSWER);
await p.evaluate(()=>window.__xm.send('سؤال'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(400);
out.readable = await p.evaluate(()=>{
  const tools=document.querySelector('.msg-tools');
  const raw=tools.dataset.text;
  return {raw: raw.slice(0,60)};
});
// offline then back online: must retry by itself
await p.evaluate(()=>{window.__net=0; window.fetch=function(){ window.__net++; return Promise.reject(new TypeError('Failed to fetch')); };});
await p.evaluate(()=>window.__xm.send('سؤال أوفلاين'));
await sleep(4000);
const offlineMsgs = await p.evaluate(()=>document.querySelectorAll('#msgs .msg').length);
await p.evaluate(()=>{ window.fetch=function(){const enc=new TextEncoder();const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'رد بعد رجوع الشبكة'}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};
  window.dispatchEvent(new Event('online')); });
await sleep(2500);
out.onlineRetry = {offlineMsgs, text: await p.evaluate(()=>document.querySelector('#msgs').innerText.replace(/\s+/g,' ').slice(-90))};
out.errs=errs;
console.log(JSON.stringify(out,null,1));
await b.close();})();
