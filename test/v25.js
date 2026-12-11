const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.evaluateOnNewDocument(()=>{
  window.__calls=[];
  window.fetch=function(url,opt){
    const u=String(url||'');
    window.__calls.push({u:u.slice(0,80), m:(opt&&opt.method)||'GET', body:(opt&&opt.body)||''});
    return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'تمام'}}]}),{status:200,headers:{'content-type':'application/json'}}));
  };
});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>{
  localStorage.clear();
  const msgs=[];
  for(let i=0;i<16;i++){ msgs.push({r:'user', c:'سؤال رقم '+(i+1)+' عن حاجة قديمة'}); msgs.push({r:'ai', c:'رد رقم '+(i+1)+' فيه تفاصيل مهمة عن الموضوع'}); }
  const chat={id:'c1', title:'محادثة طويلة', ts:Date.now(), msgs};
  localStorage.setItem('xm.chats', JSON.stringify([chat]));
  localStorage.setItem('xm.cur', JSON.stringify('c1'));
});
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
await sleep(600);
const warm=await p.evaluate(()=>window.__calls.filter(c=>/\/health/.test(c.u)).length);
await p.evaluate(()=>window.__xm.send('فكرني إحنا اتكلمنا عن إيه؟'));
await sleep(1500);
const body=await p.evaluate(()=>{
  const c=window.__calls.filter(x=>/chat\/completions/.test(x.u)).pop();
  if(!c) return null;
  let j={}; try{ j=JSON.parse(c.body); }catch(e){ return {raw:c.body.slice(0,120)}; }
  const ms=j.messages||[];
  const dig=ms.filter(m=>m.role==='system'&&/سياق أقدم/.test(m.content))[0];
  return {total:ms.length, roles:ms.map(m=>m.role).join(','), digest: dig? dig.content.slice(0,100):null};
});
console.log(JSON.stringify({warmCalls:warm, body, errs},null,1));
await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
