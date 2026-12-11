const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:1});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
const boot = await p.evaluate(()=>document.querySelector('#btn-send').className);
await p.evaluate(()=>{window.fetch=function(){const enc=new TextEncoder();const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'تم'}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
await p.evaluate(()=>window.__xm.send('اختبار'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(600);
const after = await p.evaluate(()=>({cls:document.querySelector('#btn-send').className, val:document.querySelector('#input').value, bg:getComputedStyle(document.querySelector('#btn-send')).backgroundColor, bgImg:getComputedStyle(document.querySelector('#btn-send')).backgroundImage.slice(0,30)}));
console.log(JSON.stringify({boot,after}));
await b.close();})();
