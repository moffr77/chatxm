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

// realistic mock: honours body.stream, drops the FIRST streaming answer mid-way
function mock(){
  window.__calls=[]; window.fetch=function(u,o){
    let body={}; try{body=JSON.parse((o&&o.body)||'{}');}catch(e){}
    window.__calls.push({stream:!!body.stream, n:(body.messages||[]).length});
    if(body.stream===false){
      return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد غير متدفق'}}]}),{status:200,headers:{'content-type':'application/json'}}));
    }
    const enc=new TextEncoder(); let first = window.__calls.filter(c=>c.stream).length===1;
    const st=new ReadableStream({start(c){
      if(first){ c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'نص أول. '}}]})+'\n\n')); setTimeout(()=>{try{c.error(new Error('net'));}catch(e){}},400); }
      else { c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'باقي الرد.'}}]})+'\n\ndata: [DONE]\n\n')); c.close(); }
    }});
    return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));
  };
}
let p=await page();
await p.evaluate(mock);
await p.evaluate(()=>window.__xm.send('سؤال'));
await sleep(4000);
out.afterDrop = await p.evaluate(()=>({calls:window.__calls, text:document.querySelector('#msgs').innerText.replace(/\s+/g,' ').slice(0,140), toast:document.querySelector('#toast').classList.contains('on')?document.querySelector('#toast').textContent.trim():''}));
const act=await p.evaluate(()=>{const a=document.querySelector('#toast .t-act'); if(a){a.click(); return true;} return false;});
await sleep(2500);
out.afterContinue = {clicked:act, text: await p.evaluate(()=>document.querySelector('#msgs').innerText.replace(/\s+/g,' ').slice(0,160)), calls: await p.evaluate(()=>window.__calls)};
out.errs=p.__errs;
await p.close();
console.log(JSON.stringify(out,null,1));
await b.close();})();
