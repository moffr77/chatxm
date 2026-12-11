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

// A) new chat twice must not pile up empty chats
await p.evaluate(()=>document.querySelector('#btn-newchat').click()); await sleep(200);
await p.evaluate(()=>document.querySelector('#btn-newchat').click()); await sleep(200);
out.emptyChats = await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')||'[]').length);

// B) send, delete the chat, undo
await p.evaluate(()=>{window.fetch=function(){const enc=new TextEncoder();const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'رد'}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
await p.evaluate(()=>window.__xm.send('سؤال مهم'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(400);
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(400);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click()); await sleep(500);
const before = await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')||'[]').length);
await p.evaluate(()=>{const d=document.querySelector('#chat-list .x.danger'); if(d) d.click();}); await sleep(500);
const afterDel = await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')||'[]').length);
const toastTxt = await p.evaluate(()=>document.querySelector('#toast').textContent.trim());
await p.evaluate(()=>{const a=document.querySelector('#toast .t-act'); if(a) a.click();}); await sleep(500);
const afterUndo = await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.chats')||'[]').length);
out.deleteUndo = {before, afterDel, toastTxt, afterUndo};

// C) long conversation payload: topic survives, digest bounded
await p.evaluate(()=>{
  const msgs=[];
  for(let i=0;i<60;i++){ msgs.push({r: i%2?'ai':'user', c: (i===0?'أول سؤال عن القاهرة':'رسالة رقم '+i)}); }
  const chats=[{id:'c1',title:'محادثة طويلة',msgs:msgs,model:'',ts:Date.now()}];
  localStorage.setItem('xm.chats',JSON.stringify(chats)); localStorage.setItem('xm.cur','c1');
});
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000}); await sleep(500);
await p.evaluate(()=>{window.__body=null; window.fetch=function(u,o){ if(o&&o.body){try{window.__body=JSON.parse(o.body);}catch(e){}}
  const enc=new TextEncoder();const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'تم'}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});
  return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
await p.evaluate(()=>window.__xm.send('سؤال جديد'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(300);
out.longPayload = await p.evaluate(()=>{
  const b=window.__body||{}; const ms=b.messages||[];
  const dig=(ms.find(m=>m.role==='system'&&/سياق أقدم/.test(m.content))||{}).content||'';
  return {total:ms.length, digestChars:dig.length, hasTopic:/أول سؤال عن القاهرة/.test(dig), lastRole:ms[ms.length-1].role};
});
out.errs=errs;
console.log(JSON.stringify(out,null,1));
await b.close();})();
