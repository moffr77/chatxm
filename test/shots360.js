const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots360'; require('fs').mkdirSync(S,{recursive:true});
const URL='file://'+process.env.HOME+'/chatxm/assets/www/index.html';
async function run(b,w,h,tag){
  const p=await b.newPage(); await p.setViewport({width:w,height:h,deviceScaleFactor:2});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
  await p.goto(URL,{waitUntil:'domcontentloaded'}); await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000}); await sleep(400);
  await p.evaluate(()=>{window.fetch=function(){const enc=new TextEncoder();const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'تمام، تحت أمرك.'}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};});
  await p.evaluate(()=>window.__xm.send('موضوع الأكل المصري'));
  await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000}); await sleep(200);
  await p.evaluate(()=>document.querySelector('#btn-newchat').click()); await sleep(200);
  await p.evaluate(()=>window.__xm.send('موضوع السفر'));
  await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000}); await sleep(200);
  await p.evaluate(()=>window.__voice({type:'start'})); await sleep(250);
  await p.screenshot({path:S+'/'+tag+'-listening.png'});
  await p.evaluate(()=>window.__voice({type:'end'})); await sleep(200);
  await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(300);
  await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click()); await sleep(400);
  await p.screenshot({path:S+'/'+tag+'-chats.png'});
  await p.evaluate(()=>{const s=document.querySelector('#chat-search'); s.value='السفر'; s.dispatchEvent(new Event('input'));}); await sleep(400);
  await p.screenshot({path:S+'/'+tag+'-search.png'});
  await p.close(); return errs;
}
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const e1=await run(b,360,780,'w360');
const e2=await run(b,800,360,'l800');
console.log(JSON.stringify({e1,e2}));
await b.close();})();
