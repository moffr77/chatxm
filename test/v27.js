const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots27'; fs.mkdirSync(S,{recursive:true});
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--hide-scrollbars','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.evaluateOnNewDocument(()=>{
  window.fetch=function(url,opt){
    const u=String(url||'');
    if(u.indexOf('/health')>=0) return Promise.resolve(new Response('{}',{status:200}));
    const enc=new TextEncoder();
    const st=new ReadableStream({start(c){
      c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:'الرد بدأ ينزل وبعدين'}}]})+'\n\n'));
      setTimeout(()=>{ try{ c.error(new Error('net dropped')); }catch(e){} },300);
    }});
    return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));
  };
});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>{
  localStorage.clear();
  const msgs=[];
  for(let i=0;i<10;i++){ msgs.push({r:'user',c:'سؤال '+(i+1)}); msgs.push({r:'ai',c:'رد طويل رقم '+(i+1)+' فيه كذا سطر عشان المحادثة تبقى طويلة أوي وتحتاج سكرول.'}); }
  localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'طويلة',ts:Date.now(),msgs}]));
  localStorage.setItem('xm.cur',JSON.stringify('c1'));
});
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
await sleep(700);
// scroll up -> button appears
await p.evaluate(()=>{const b=document.querySelector('#msgs'); b.scrollTop=0; b.dispatchEvent(new Event('scroll'));});
await sleep(300);
const visUp=await p.evaluate(()=>{const t=document.querySelector('#to-bottom'); return {hidden:t.hidden, shown:!!t.offsetParent};});
await p.screenshot({path:S+'/01-scroll-button.png'});
await p.evaluate(()=>document.querySelector('#to-bottom').click());
await sleep(500);
const afterClick=await p.evaluate(()=>{const t=document.querySelector('#to-bottom'); const b=document.querySelector('#msgs');
  return {hidden:t.hidden, atBottom:(b.scrollHeight-b.scrollTop-b.clientHeight)<10};});
// partial stream that dies
await p.evaluate(()=>window.__xm.send('اكتب لي حاجة'));
await sleep(2500);
const partial=await p.evaluate(()=>{
  const ai=[...document.querySelectorAll('.msg.ai .bubble')];
  const last=ai.length?ai[ai.length-1].innerText:'';
  return {last:last.slice(0,80), kept:/الرد بدأ/.test(last), note:/اتقطع/.test(last)};
});
await p.screenshot({path:S+'/02-partial.png'});
console.log(JSON.stringify({visUp, afterClick, partial, errs},null,1));
await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
