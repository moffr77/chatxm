const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots23'; fs.mkdirSync(S,{recursive:true});
const out={};
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:5000});
await sleep(300);

out.sysPrompt = await p.evaluate(()=>new Promise(res=>{
  const orig=window.fetch;
  window.fetch=function(url,opt){
    try{
      const body=JSON.parse(opt.body||'{}');
      const sys=(body.messages||[]).find(m=>m.role==='system');
      window.fetch=orig;
      res(sys?sys.content:'NO SYS');
    }catch(e){ window.fetch=orig; res('ERR'); }
    return Promise.resolve(new Response('{"choices":[{"message":{"content":"ok"}}]}',{status:200,headers:{'content-type':'application/json'}}));
  };
  window.__xm.send('اختبار');
}));
await sleep(600);
out.sysHasDate = /النهاردة/.test(out.sysPrompt) && /2026/.test(out.sysPrompt);
out.sysPrompt = out.sysPrompt.slice(-420);

// image fallback
await p.evaluate(()=>{
  const orig=window.fetch;
  window.fetch=function(url,opt){
    if(String(url).indexOf('/v1/images/generations')>=0){
      return Promise.resolve(new Response('{"error":{"message":"quota exceeded"}}',{status:429,headers:{'content-type':'application/json'}}));
    }
    return orig.apply(this,arguments);
  };
});
const t0=Date.now();
await p.evaluate(()=>window.__xm.send('اعملي صورة تفاحة حمرا على طربيزة خشب'));
let img=null;
for(let i=0;i<120;i++){
  await sleep(500);
  const st=await p.evaluate(()=>{
    const busy=document.querySelector('#btn-send').classList.contains('stop');
    const imgs=[...document.querySelectorAll('.msg.ai .bubble-img img')];
    const last=imgs[imgs.length-1];
    return {busy, src:last?(last.getAttribute('src')||''):''};
  });
  if(st.src.startsWith('data:image')){ img=st; break; }
  if(!st.busy && i>6) break;
}
out.fallback={ok:!!img, ms:Date.now()-t0};
if(img){ fs.writeFileSync('/tmp/gen/app-fallback.jpg', Buffer.from(img.src.split(',')[1],'base64')); }
await p.screenshot({path:S+'/01-fallback-image.png'});

// stop generation
await p.evaluate(()=>{document.querySelector('#btn-newchat').click();});
await sleep(600);
await p.evaluate(()=>{window.__xm.send('اكتب لي قصة طويلة عن القاهرة');});
await sleep(1500);
const beforeStop=await p.evaluate(()=>({stop:document.querySelector('#btn-send').classList.contains('stop')}));
await p.click('#btn-send');
await sleep(1000);
const afterStop=await p.evaluate(()=>{
  const bs=[...document.querySelectorAll('.msg.ai .bubble')];
  return {stop:document.querySelector('#btn-send').classList.contains('stop'), text:(bs.length?bs[bs.length-1].innerText:'').slice(0,100)};
});
out.stop={before:beforeStop.stop, after:afterStop.stop, kept:afterStop.text};
await p.screenshot({path:S+'/02-stopped.png'});

// rate limit countdown
await p.evaluate(()=>{
  window.fetch=function(){ return Promise.resolve(new Response('{"error":{"message":"RATE_LIMIT"}}',{status:429,headers:{'content-type':'application/json'}})); };
});
await p.evaluate(()=>{document.querySelector('#btn-newchat').click();});
await sleep(600);
await p.evaluate(()=>window.__xm.send('سؤال سريع'));
await sleep(1600);
out.countdown=await p.evaluate(()=>{
  const e=document.querySelector('#progress');
  return {shown:!e.hidden, label:(document.querySelector('#progress-label')||{}).textContent, w:(document.querySelector('#progress-bar')||{}).style.width};
});
await p.screenshot({path:S+'/03-countdown.png'});
out.errTools=await p.evaluate(()=>[...document.querySelectorAll('.msg.ai .msg-tools .mini')].map(x=>x.textContent));

// conversation search
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:5000});
await p.evaluate(()=>{
  localStorage.setItem('xm.chats',JSON.stringify([
    {id:'a',title:'وصفة كشري',ts:Date.now(),msgs:[{r:'user',c:'ازاي اعمل كشري',t:1},{r:'ai',c:'كشري بالعدس والأرز',t:2}]},
    {id:'b',title:'كود بايثون',ts:Date.now()-1000,msgs:[{r:'user',c:'اكتبلي دالة',t:1},{r:'ai',c:'def add',t:2}]},
    {id:'c',title:'اخبار اليوم',ts:Date.now()-2000,msgs:[{r:'user',c:'ايه الاخبار',t:1},{r:'ai',c:'اخبار التقنية',t:2}]}
  ]));
});
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:5000});
await p.evaluate(()=>window.__xm.openSheet('chats'));
await sleep(500);
out.searchAll=await p.evaluate(()=>[...document.querySelectorAll('#chat-list .n')].map(e=>e.textContent));
await p.type('#chat-search','كود');
await sleep(400);
out.searchFiltered=await p.evaluate(()=>[...document.querySelectorAll('#chat-list .n')].map(e=>e.textContent));
await p.screenshot({path:S+'/04-chat-search.png'});

out.errs=errs;
console.log(JSON.stringify(out,null,1));
await b.close();})();
