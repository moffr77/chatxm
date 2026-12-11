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
await p.evaluate(()=>{window.fetch=function(){const enc=new TextEncoder();const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'رد'}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});

// chat A
await p.evaluate(()=>window.__xm.send('موضوع الأكل المصري'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(200);
// chat B
await p.evaluate(()=>document.querySelector('#btn-newchat').click()); await sleep(200);
await p.evaluate(()=>window.__xm.send('موضوع السفر'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(200);
// back to A and send again: A must jump to the top
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(300);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click()); await sleep(400);
await p.evaluate(()=>{const items=[...document.querySelectorAll('#chat-list .item')]; const a=items.find(i=>/الأكل/.test(i.textContent)); a.click();});
await sleep(500);
await p.evaluate(()=>window.__xm.send('سؤال كمان عن الأكل'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(300);
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(300);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click()); await sleep(400);
out.order = await p.evaluate(()=>[...document.querySelectorAll('#chat-list .item .n')].map(e=>e.textContent));
// search a word that is inside a message, not the title
await p.evaluate(()=>{const s=document.querySelector('#chat-search'); s.value='الأكل'; s.dispatchEvent(new Event('input'));});
await sleep(400);
out.search = await p.evaluate(()=>[...document.querySelectorAll('#chat-list .item')].map(i=>({n:i.querySelector('.n').textContent, d:i.querySelector('.d').textContent.slice(0,40), hit:i.querySelector('.d').classList.contains('hit')})));
// voice listening state
await p.evaluate(()=>window.__voice({type:'start'}));
await sleep(200);
out.listening = await p.evaluate(()=>({cls:document.querySelector('#btn-mic').className, lbl:document.querySelector('#btn-mic span').textContent, ph:document.querySelector('#input').placeholder}));
await p.screenshot({path:'/tmp/flow/listening.png'});
await p.evaluate(()=>window.__voice({type:'end'}));
await sleep(200);
out.afterEnd = await p.evaluate(()=>({cls:document.querySelector('#btn-mic').className, lbl:document.querySelector('#btn-mic span').textContent, ph:document.querySelector('#input').placeholder}));
out.errs=errs;
console.log(JSON.stringify(out,null,1));
await b.close();})();
