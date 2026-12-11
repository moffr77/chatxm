const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file://'+process.env.HOME+'/chatxm/assets/www/index.html';
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.goto(URL,{waitUntil:'domcontentloaded'}); await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000}); await sleep(300);
await p.evaluate(()=>{window.__copied=null; navigator.clipboard.writeText=function(t){window.__copied=t; return Promise.resolve();};});
const A='## عنوان\n\n**نقطة أولى**\n\n- بند أول\n- بند تاني';
await p.evaluate((A)=>{window.fetch=function(){const enc=new TextEncoder();const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:A}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};},A);
await p.evaluate(()=>window.__xm.send('سؤال'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(300);
await p.evaluate(()=>{const b=[...document.querySelectorAll('.msg-tools .mini')].find(x=>/نسخ/.test(x.textContent)); b.click();});
await sleep(400);
console.log(JSON.stringify({copied: await p.evaluate(()=>window.__copied), errs}));
await b.close();})();
