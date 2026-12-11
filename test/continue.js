const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file://'+process.env.HOME+'/chatxm/assets/www/index.html';
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.goto(URL,{waitUntil:'domcontentloaded'}); await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000}); await sleep(300);
// first two attempts fail mid-stream, the third (from the toast) succeeds
await p.evaluate(()=>{window.__n=0; window.fetch=function(u,o){
  let body={}; try{body=JSON.parse((o&&o.body)||'{}');}catch(e){}
  window.__n++;
  const enc=new TextEncoder();
  if(body.stream===false){ return Promise.resolve(new Response('bad gateway',{status:502})); }
  const fail = window.__n<=2;
  const st=new ReadableStream({start(c){
    if(fail){ c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'نص أول. '}}]})+'\n\n')); setTimeout(()=>{try{c.error(new Error('net'));}catch(e){}},300); }
    else { c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'باقي الرد.'}}]})+'\n\ndata: [DONE]\n\n')); c.close(); }
  }});
  return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
await p.evaluate(()=>window.__xm.send('سؤال'));
await sleep(4000);
const dropped = await p.evaluate(()=>({n:window.__n, text:document.querySelector('#msgs').innerText.replace(/\s+/g,' ').slice(0,120), toast:document.querySelector('#toast').classList.contains('on')?document.querySelector('#toast').textContent.trim():'', act:!!document.querySelector('#toast .t-act')}));
await p.screenshot({path:'/tmp/flow/drop2.png'});
const clicked = await p.evaluate(()=>{const a=document.querySelector('#toast .t-act'); if(a){a.click(); return a.textContent.trim();} return null;});
await sleep(2500);
const after = await p.evaluate(()=>({n:window.__n, text:document.querySelector('#msgs').innerText.replace(/\s+/g,' ').slice(0,160)}));
console.log(JSON.stringify({dropped, clicked, after, errs},null,1));
await b.close();})();
