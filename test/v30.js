const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const TINY=fs.readFileSync('/tmp/tiny.b64','utf8').trim();
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.evaluateOnNewDocument((tiny)=>{
  window.__img=0; window.__poll=0;
  window.fetch=function(url,opt){
    const u=String(url||'');
    if(u.indexOf('/health')>=0) return Promise.resolve(new Response('{}',{status:200}));
    if(u.indexOf('/v1/images/generations')>=0){
      window.__img++;
      if(window.__img===1) return Promise.resolve(new Response('{"error":{"message":"upstream down"}}',{status:503,headers:{'content-type':'application/json'}}));
      return Promise.resolve(new Response(JSON.stringify({data:[{b64_json:tiny}],model:'@cf/black-forest-labs/flux-1-schnell'}),{status:200,headers:{'content-type':'application/json'}}));
    }
    if(u.indexOf('pollinations')>=0){ window.__poll++; return Promise.resolve(new Response('nope',{status:500})); }
    return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'ok'}}]}),{status:200,headers:{'content-type':'application/json'}}));
  };
}, TINY);
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear());
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
await sleep(500);
await p.evaluate(()=>window.__xm.send('اعملي صورة لمقهى اسمه نجمة'));
for(let i=0;i<25;i++){ await sleep(400); const done=await p.evaluate(()=>!document.querySelector('#btn-send').classList.contains('stop')); if(done) break; }
const st=await p.evaluate(()=>{
  const imgs=[...document.querySelectorAll('.msg.ai .bubble-img img')];
  const errs2=[...document.querySelectorAll('.msg.ai .bubble')].map(x=>x.innerText).filter(t=>/مش قادر|مفيش/.test(t));
  return {imgRequests:window.__img, poll:window.__poll, gotImage:imgs.length>0, errText:errs2.slice(-1)[0]||null};
});
console.log(JSON.stringify({...st, errs},null,1));
await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
