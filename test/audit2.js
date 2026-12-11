const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/audit2'; require('fs').mkdirSync(S,{recursive:true});
const URL='file://'+process.env.HOME+'/chatxm/assets/www/index.html';
const ANSWER='أهلاً بيك\n\n**القاهرة** مدينة ما بتنامش:\n\n1. اتمشى في وسط البلد\n2. اشرب شاي على النيل\n3. جرب كشري في مكان قديم\n\nعايز أخططلك يوم كامل؟';
const CHECK=`(()=>{
  const out={clip:[],latin:[],overlap:[],offscreen:[]};
  const vis=e=>{const s=getComputedStyle(e);const r=e.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&r.width>1&&r.height>1;};
  const root=document.querySelector('.screen.active')||document.body;
  document.querySelectorAll('.screen.active *, #sheet-mask.on *').forEach(e=>{
    if(!vis(e)) return;
    if(e.scrollWidth>e.clientWidth+1 && getComputedStyle(e).overflow!=='auto' && getComputedStyle(e).overflowX!=='auto' && e.children.length===0 && e.textContent.trim())
      out.clip.push((e.className||e.tagName)+': '+e.textContent.trim().slice(0,26));
    const t=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ').trim();
    if(t && /[A-Za-z]{2,}/.test(t) && !/CHAT|XM|FILE|DOC|PDF|PNG|JPG|KB|MB/.test(t)) out.latin.push((e.className||e.tagName)+': '+t.slice(0,40));
    const r=e.getBoundingClientRect();
    if(r.right>window.innerWidth+1||r.left<-1) out.offscreen.push((e.className||e.tagName)+' '+Math.round(r.left)+'..'+Math.round(r.right));
  });
  const btns=[...document.querySelectorAll('.screen.active button, #sheet-mask.on button')].filter(vis);
  for(let i=0;i<btns.length;i++)for(let j=i+1;j<btns.length;j++){
    const a=btns[i].getBoundingClientRect(), c=btns[j].getBoundingClientRect();
    const ox=Math.min(a.right,c.right)-Math.max(a.left,c.left), oy=Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top);
    if(ox>4&&oy>4) out.overlap.push((btns[i].textContent.trim()||btns[i].className).slice(0,18)+' <> '+(btns[j].textContent.trim()||btns[j].className).slice(0,18));
  }
  return out;
})()`;

(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.goto(URL,{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
await sleep(400);
const report={};

async function shot(name){ await sleep(350); await p.screenshot({path:S+'/'+name+'.png'}); report[name]=await p.evaluate(CHECK); }

// seed a conversation + a saved reply + a chat title
await p.evaluate((A)=>{window.fetch=function(){const enc=new TextEncoder();
 const st=new ReadableStream({start(c){c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:A}}]})+'\n\ndata: [DONE]\n\n'));c.close();}});
 return Promise.resolve(new Response(st,{status:200,headers:{'content-type':'text/event-stream'}}));};},ANSWER);
await p.evaluate(()=>window.__xm.send('اقترحلي حاجات أعملها في القاهرة'));
await p.waitForFunction(()=>!document.querySelector('#btn-send').classList.contains('stop'),{timeout:15000});
await sleep(700);
await p.evaluate(()=>document.activeElement.blur());

for(const theme of ['dark','light']){
  const cur=await p.evaluate(()=>document.documentElement.getAttribute('data-theme'));
  if(cur!==theme){ await p.evaluate(()=>document.querySelector('[data-act="theme"]').click()); await sleep(400); }
  await shot('answer-'+theme);
  // save a reply for the saved sheet
  await p.evaluate(()=>{const b=[...document.querySelectorAll('.msg-tools .mini')].find(x=>/حفظ/.test(x.textContent)); if(b) b.click();});
  await sleep(300);
  await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(500);
  await shot('menu-'+theme);
  for(const view of ['chats','saved','files','settings','about']){
    await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(300);
    await p.evaluate((v)=>document.querySelector('.menu-item[data-act="'+v+'"]').click(),view); await sleep(500);
    await shot(view+'-'+theme);
    await p.evaluate(()=>{const b=document.querySelector('.sheet-view.on .sheet-back'); if(b) b.click();}); await sleep(300);
    await p.evaluate(()=>{const m=document.querySelector('#sheet-mask'); if(m&&m.classList.contains('on')) m.click();}); await sleep(300);
  }
  // image mode
  await p.evaluate(()=>document.querySelector('#btn-img').click()); await sleep(400);
  await shot('imgmode-'+theme);
  await p.evaluate(()=>document.querySelector('#imgmode-x').click()); await sleep(300);
}
console.log(JSON.stringify({report,errs},null,1));
await b.close();})();
