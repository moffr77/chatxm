const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file://'+process.env.HOME+'/chatxm/assets/www/index.html';
const out={};
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
async function page(){const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
  await p.goto(URL,{waitUntil:'domcontentloaded'}); await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000}); await sleep(300); p.__errs=errs; return p;}

// A) continue after a dropped answer
let p=await page();
await p.evaluate(()=>{window.__calls=0; window.fetch=function(){ window.__calls++;
  const enc=new TextEncoder();
  const st=new ReadableStream({start(c){
    if(window.__calls===1){ c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'نص أول. '}}]})+'\n\n')); setTimeout(()=>{try{c.error(new Error('x'));}catch(e){}},400); }
    else { c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'تكملة الرد.'}}]})+'\n\ndata: [DONE]\n\n')); c.close(); }
  }});
  return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
await p.evaluate(()=>window.__xm.send('سؤال'));
await sleep(2500);
const before=await p.evaluate(()=>({calls:window.__calls, toast:document.querySelector('#toast').textContent.trim()}));
await p.evaluate(()=>{const a=document.querySelector('#toast .t-act'); if(a) a.click();});
await sleep(2500);
out.continueAction={before, after: await p.evaluate(()=>({calls:window.__calls, msgs:document.querySelectorAll('#msgs .msg').length, text:document.querySelector('#msgs').innerText.replace(/\s+/g,' ').slice(0,100)})), errs:p.__errs};
await p.close();

// B) regenerate (تاني) replaces the answer
p=await page();
await p.evaluate(()=>{window.__calls=0; window.fetch=function(){ window.__calls++;
  const enc=new TextEncoder(); const txt = window.__calls===1? 'الرد الأصلي' : 'رد جديد بعد التاني';
  const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:txt}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});
  return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
await p.evaluate(()=>window.__xm.send('سؤال'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(400);
const b1=await p.evaluate(()=>({msgs:document.querySelectorAll('#msgs .msg').length, text:document.querySelector('#msgs').innerText.replace(/\s+/g,' ')}));
await p.evaluate(()=>{const b=[...document.querySelectorAll('.msg-tools .mini')].find(x=>/تاني/.test(x.textContent)); if(b) b.click();});
await sleep(1500);
out.regenerate={before:b1, after: await p.evaluate(()=>({msgs:document.querySelectorAll('#msgs .msg').length, text:document.querySelector('#msgs').innerText.replace(/\s+/g,' ')})), errs:p.__errs};
await p.close();

// C) copy button
p=await page();
await p.evaluate(()=>{window.fetch=function(){const enc=new TextEncoder();const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'نص للنسخ'}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
await p.evaluate(()=>window.__xm.send('سؤال'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(300);
await p.evaluate(()=>{const b=[...document.querySelectorAll('.msg-tools .mini')].find(x=>/نسخ/.test(x.textContent)); if(b) b.click();});
await sleep(600);
out.copy={toast:await p.evaluate(()=>document.querySelector('#toast').textContent.trim()), errs:p.__errs};
await p.close();
console.log(JSON.stringify(out,null,1));
await b.close();})();
