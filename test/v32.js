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
out.idle = await p.evaluate(()=>window.__xm.back());
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(400);
out.sheetOpen = await p.evaluate(()=>({res:window.__xm.back(), open:document.querySelector('#sheet-mask').classList.contains('on')}));
await sleep(300);
await p.evaluate(()=>document.querySelector('#btn-img').click()); await sleep(300);
out.imgMode = await p.evaluate(()=>({res:window.__xm.back(), imgmode:!document.querySelector('#imgmode').hidden}));
// settings persistence: name + instruction reach the payload after a reload
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(300);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="settings"]').click()); await sleep(400);
await p.evaluate(()=>{document.querySelector('#set-name').value='محمد'; document.querySelector('#set-instr').value='اشرح ببساطة'; document.querySelector('#set-egy').checked=true;});
await p.evaluate(()=>document.querySelector('#btn-save-settings').click()); await sleep(500);
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000}); await sleep(500);
await p.evaluate(()=>{window.__body=null; window.fetch=function(u,o){ if(o&&o.body){try{window.__body=JSON.parse(o.body);}catch(e){}}
  const enc=new TextEncoder();const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'تم'}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});
  return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
await p.evaluate(()=>window.__xm.send('اهلا'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(300);
out.settings = await p.evaluate(()=>{const sys=((window.__body||{}).messages||[])[0].content; return {hasName:/محمد/.test(sys), hasInstr:/اشرح ببساطة/.test(sys), hasEgy:/العامية المصرية/.test(sys)};});
out.errs=errs;
console.log(JSON.stringify(out,null,1));
await b.close();})();
