const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/flow'; require('fs').mkdirSync(S,{recursive:true});
const URL='file://'+process.env.HOME+'/chatxm/assets/www/index.html';
const out={};
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.goto(URL,{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
await sleep(300);

// 1) good answer, then restart
await p.evaluate(()=>{window.fetch=function(){const enc=new TextEncoder();
 const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'أول رد كامل'}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});
 return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
await p.evaluate(()=>window.__xm.send('سؤال أول'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(500);
out.afterFirst = await p.evaluate(()=>({msgs:document.querySelectorAll('#msgs .msg').length, text:document.querySelector('#msgs').innerText.replace(/\s+/g,' ').slice(0,80)}));

await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
await sleep(600);
out.afterReload = await p.evaluate(()=>({msgs:document.querySelectorAll('#msgs .msg').length, text:document.querySelector('#msgs').innerText.replace(/\s+/g,' ').slice(0,80)}));

// second question after restart: history must be in the payload
await p.evaluate(()=>{window.__lastBody=null; window.fetch=function(u,o){ if(o&&o.body){ try{window.__lastBody=JSON.parse(o.body);}catch(e){} }
  const enc=new TextEncoder();
  const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'رد تاني'}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});
  return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
await p.evaluate(()=>window.__xm.send('سؤال تاني'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(400);
out.secondPayload = await p.evaluate(()=>{const b=window.__lastBody; return b? {n:(b.messages||[]).length, roles:(b.messages||[]).map(m=>m.role).join(','), last:(b.messages||[]).slice(-2).map(m=>m.content.slice(0,20))} : null;});
out.afterSecond = await p.evaluate(()=>({msgs:document.querySelectorAll('#msgs .msg').length}));

// 2) network drop mid-answer
const p2=await b.newPage(); await p2.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs2=[]; p2.on('pageerror',e=>errs2.push(String(e).slice(0,140)));
await p2.goto(URL,{waitUntil:'domcontentloaded'});
await p2.evaluate(()=>localStorage.clear()); await p2.reload({waitUntil:'domcontentloaded'});
await p2.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
await sleep(300);
await p2.evaluate(()=>{window.fetch=function(){const enc=new TextEncoder(); let i=0;
  const st=new ReadableStream({start(c){
    c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'الجزء الأول من الرد. '}}]})+'\n\n'));
    setTimeout(()=>{ try{ c.error(new Error('network down')); }catch(e){} }, 500);
  }});
  return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
await p2.evaluate(()=>window.__xm.send('سؤال بيقطع'));
await sleep(3000);
out.drop = await p2.evaluate(()=>({
  msgs:document.querySelectorAll('#msgs .msg').length,
  text:document.querySelector('#msgs').innerText.replace(/\s+/g,' ').slice(0,120),
  toast:document.querySelector('#toast').classList.contains('on')?document.querySelector('#toast').textContent.trim():'',
  busy:document.querySelector('#btn-send').classList.contains('stop'),
  userQuestionShown:/سؤال بيقطع/.test(document.querySelector('#msgs').innerText)
}));
await p2.screenshot({path:S+'/drop.png'});
console.log(JSON.stringify({out,errs,errs2},null,1));
await b.close();})();
