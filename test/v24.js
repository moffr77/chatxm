const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots24'; fs.mkdirSync(S,{recursive:true});
const out={};
const ANSWER = 'أهلاً بيك 👋\n\n**القاهرة** مدينة ما بتنامش. لو عايز تستمتع بيها:\n\n1. اتمشى في وسط البلد بعد المغرب\n2. اشرب شاي على النيل\n3. جرب كشري في مكان قديم\n\nعايز أخططلك يوم كامل؟';
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear());
await p.reload({waitUntil:'domcontentloaded'});
await sleep(500);
await p.screenshot({path:S+'/01-splash.png'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:6000});
await sleep(400);
await p.screenshot({path:S+'/02-empty-dark.png'});

out.chips = await p.evaluate(()=>{
  const cs=[...document.querySelectorAll('#ce-chips .ce-chip')];
  if(!cs.length) return {count:0};
  cs[1].click();
  return {count:cs.length, value:document.querySelector('#input').value, sendDim:document.querySelector('#btn-send').classList.contains('dim')};
});
await sleep(250);
await p.screenshot({path:S+'/03-chip-filled.png'});
await p.evaluate(()=>{document.querySelector('#input').value='';document.querySelector('#input').dispatchEvent(new Event('input'));});

await p.evaluate((ANSWER)=>{
  window.fetch=function(url,opt){
    const u=String(url);
    if(u.indexOf('/v1/images/generations')>=0)
      return Promise.resolve(new Response('{"error":{"message":"quota"}}',{status:429,headers:{'content-type':'application/json'}}));
    const body=(opt&&opt.body)||'';
    if(body.indexOf('"stream":true')>=0){
      const enc=new TextEncoder();
      const chunks=[ANSWER.slice(0,20),ANSWER.slice(20,60),ANSWER.slice(60)];
      let i=0;
      const st=new ReadableStream({start(c){
        const t=setInterval(()=>{
          if(i>=chunks.length){c.enqueue(enc.encode('data: [DONE]\n\n'));c.close();clearInterval(t);return;}
          c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:chunks[i]}}]})+'\n\n'));i++;
        },700);
      }});
      return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));
    }
    return new Promise(r=>setTimeout(()=>r(new Response(JSON.stringify({choices:[{message:{content:ANSWER}}]}),{status:200,headers:{'content-type':'application/json'}})),900));
  };
}, ANSWER);

await p.evaluate(()=>window.__xm.send('اقترحلي حاجات أعملها في القاهرة'));
await sleep(700);
await p.screenshot({path:S+'/04-typing.png'});
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(700);
await p.screenshot({path:S+'/05-answer-dark.png'});
out.tools = await p.evaluate(()=>[...document.querySelectorAll('.msg-tools .mini')].map(b=>b.textContent.trim()));
out.bubbleBg = await p.evaluate(()=>{const b=document.querySelector('.msg.me .bubble');return b?getComputedStyle(b).backgroundImage.slice(0,60):'none';});

await p.evaluate(()=>{document.querySelector('[data-act="theme"]').click();});
await sleep(500);
await p.screenshot({path:S+'/06-answer-light.png'});

const jpg = fs.readFileSync('/downloads/chatxm/providers/1-flux-1-schnell.jpg').toString('base64');
await p.evaluate((data)=>{
  document.querySelector('[data-act="theme"]').click();
  const chats=JSON.parse(localStorage.getItem('xm.chats')||'[]');
  const c=chats[0]; if(!c) return;
  c.msgs.push({r:'user', c:'اعملي صورة فيل ماشي في شارع مصري'});
  c.msgs.push({r:'ai', c:'الصورة اللي طلبتها: فيل ماشي في شارع مصري', img:'data:image/jpeg;base64,'+data, prompt:'elephant walking in an egyptian street'});
  localStorage.setItem('xm.chats', JSON.stringify(chats));
  localStorage.setItem('xm.cur', JSON.stringify(c.id));
}, jpg);
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:6000});
await sleep(900);
await p.evaluate(()=>{const b=document.querySelector('#msgs');b.scrollTop=b.scrollHeight;});
await sleep(300);
await p.screenshot({path:S+'/07-image-card.png'});

await p.evaluate(()=>{document.querySelector('[data-act="theme"]').click();document.querySelector('#btn-newchat').click();});
await sleep(700);
await p.screenshot({path:S+'/08-empty-light.png'});

out.errs=errs;
fs.writeFileSync(S+'/report.json',JSON.stringify(out,null,1));
console.log(JSON.stringify(out,null,1));
await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
