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

// 1) totally offline
await p.evaluate(()=>{window.fetch=function(){return Promise.reject(new TypeError('Failed to fetch'));};});
await p.evaluate(()=>window.__xm.send('سؤال بدون نت'));
await sleep(6000);
out.offline = await p.evaluate(()=>({msgs:document.querySelectorAll('#msgs .msg').length, text:document.querySelector('#msgs').innerText.replace(/\s+/g,' ').slice(0,160), busy:document.querySelector('#btn-send').classList.contains('stop')}));
await p.screenshot({path:'/tmp/flow/offline.png'});

// 2) long answer render cost
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000}); await sleep(300);
await p.evaluate(()=>{const big=('كلام طويل بيتكرر في الرد. ').repeat(220); window.fetch=function(){const enc=new TextEncoder();const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:big}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
const t0=Date.now();
await p.evaluate(()=>window.__xm.send('سؤال طويل'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:20000});
out.longAnswer = {ms: Date.now()-t0, chars: await p.evaluate(()=>document.querySelector('#msgs .msg.ai .bubble').textContent.length)};

// 3) draft kept when switching chats?
await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='مسودة مش مبعوتة'; i.dispatchEvent(new Event('input'));});
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(300);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="newchat"]').click()); await sleep(400);
const afterSwitch = await p.evaluate(()=>document.querySelector('#input').value);
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(300);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click()); await sleep(400);
await p.evaluate(()=>{const it=document.querySelector('#chat-list .item .n'); if(it) it.parentElement.parentElement.click();}); await sleep(500);
out.draft = {afterSwitch, back: await p.evaluate(()=>document.querySelector('#input').value)};
out.errs=errs;
console.log(JSON.stringify(out,null,1));
await b.close();})();
