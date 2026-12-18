const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const MOCK=`window.__hits=[];const of=window.fetch;window.fetch=function(u,o){const s=String(u);window.__hits.push(s.slice(0,60));if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد من الموك'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();
p.on('console',m=>console.log('PAGE',m.type(),m.text().slice(0,200)));
p.on('pageerror',e=>console.log('ERR',String(e).slice(0,200)));
await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await sleep(1600);
const r=await p.evaluate(async()=>{
  const out={};
  try{
    const res=await window.__xm.chatComplete([{role:'user',content:'مرحبا'}],{model:'xm-smart',onDelta:function(){}});
    out.res=res;
  }catch(e){out.err=String(e&&e.message||e);}
  out.hits=window.__hits;
  return out;
});
console.log(JSON.stringify(r,null,1));
await b.close();})();
