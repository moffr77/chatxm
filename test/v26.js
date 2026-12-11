const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.evaluateOnNewDocument(()=>{
  window.__n=0;
  window.fetch=function(url,opt){
    const u=String(url||'');
    if(u.indexOf('/health')>=0) return Promise.resolve(new Response('{}',{status:200}));
    window.__n++;
    if(window.__n===1) return Promise.resolve(new Response('{"error":{"message":"upstream hiccup"}}',{status:502,headers:{'content-type':'application/json'}}));
    return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'الرد بعد المحاولة التانية'}}]}),{status:200,headers:{'content-type':'application/json'}}));
  };
});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear());
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
await sleep(400);
await p.evaluate(()=>window.__xm.send('سؤال بيقع أول مرة'));
for(let i=0;i<20;i++){
  await sleep(400);
  const done=await p.evaluate(()=>!document.querySelector('#btn-send').classList.contains('stop'));
  if(done) break;
}
const st=await p.evaluate(()=>{
  const ai=[...document.querySelectorAll('.msg.ai .bubble')];
  return {requests:window.__n, last:(ai.length?ai[ai.length-1].innerText:'').slice(0,60), err:!!document.querySelector('.msg.ai .bubble')&&/[Cc]ode|واقعة/.test(ai.length?ai[ai.length-1].innerText:'')};
});
console.log(JSON.stringify({...st, errs},null,1));
await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
