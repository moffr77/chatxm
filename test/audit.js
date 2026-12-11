const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/audit'; require('fs').mkdirSync(S,{recursive:true});
const URL='file://'+process.env.HOME+'/chatxm/assets/www/index.html';

async function fresh(b){
  const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
  await p.goto(URL,{waitUntil:'domcontentloaded'});
  await p.evaluate(()=>localStorage.clear());
  await p.reload({waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
  await sleep(350); p.__errs=errs; return p;
}
const SIG = `(()=>{
  const vis=(el)=>{ if(!el) return false; const s=getComputedStyle(el); const r=el.getBoundingClientRect(); return s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0; };
  const sheets=[...document.querySelectorAll('.sheet-view')].filter(v=>v.classList.contains('on')).map(v=>v.dataset.view);
  return {
    sheetOpen: vis(document.querySelector('#sheet-mask')) && document.querySelector('#sheet-mask').classList.contains('open'),
    sheetView: sheets.join(','),
    toast: (document.querySelector('#toast').classList.contains('on')?document.querySelector('#toast').textContent.trim():''),
    input: document.querySelector('#input').value,
    msgs: document.querySelectorAll('#msgs .msg').length,
    theme: document.documentElement.getAttribute('data-theme'),
    imgmode: !document.querySelector('#imgmode').hidden,
    preview: !document.querySelector('#preview').hidden,
    progress: !document.querySelector('#progress').hidden,
    storage: Object.keys(localStorage).sort().join('|'),
    chatCount: (JSON.parse(localStorage.getItem('xm.chats')||'[]')).length
  };
})()`;

(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const out={noop:[],errors:[],details:[]};

const targets=[
  ['#btn-menu','header menu'],
  ['#btn-newchat','header new chat'],
  ['#ce-chips .ce-chip:nth-child(1)','chip 1'],
  ['#ce-chips .ce-chip:nth-child(2)','chip 2'],
  ['#ce-chips .ce-chip:nth-child(3)','chip 3'],
  ['#ce-chips .ce-chip:nth-child(4)','chip 4'],
  ['#btn-img','composer image'],
  ['#btn-attach','composer attach'],
  ['#btn-mic','composer mic'],
  ['#btn-send','composer send (empty)']
];
for(const [sel,label] of targets){
  const p=await fresh(b);
  const before=await p.evaluate(SIG);
  let clicked=await p.evaluate((sel)=>{const e=document.querySelector(sel); if(!e) return false; e.click(); return true;},sel);
  await sleep(600);
  const after=await p.evaluate(SIG);
  const changed = JSON.stringify(before)!==JSON.stringify(after);
  out.details.push({label, clicked, changed, before: before.sheetView+'|'+before.imgmode+'|'+before.input, after: after.sheetView+'|'+after.imgmode+'|'+after.toast});
  if(!changed) out.noop.push(label);
  if(p.__errs.length) out.errors.push({label, errs:p.__errs});
  await p.close();
}
// send with text
{
  const p=await fresh(b);
  await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='مرحبا'; i.dispatchEvent(new Event('input'));});
  const before=await p.evaluate(SIG);
  await p.evaluate(()=>document.querySelector('#btn-send').click());
  await sleep(1200);
  const after=await p.evaluate(SIG);
  out.details.push({label:'composer send (with text)', clicked:true, changed:JSON.stringify(before)!==JSON.stringify(after), before:before.msgs+' msgs', after:after.msgs+' msgs'});
  if(JSON.stringify(before)===JSON.stringify(after)) out.noop.push('composer send (with text)');
  if(p.__errs.length) out.errors.push({label:'send', errs:p.__errs});
  await p.close();
}
// menu rows
for(const act of ['newchat','chats','theme','saved','files','settings','about']){
  const p=await fresh(b);
  await p.evaluate(()=>document.querySelector('#btn-menu').click());
  await sleep(500);
  const before=await p.evaluate(SIG);
  await p.evaluate((act)=>document.querySelector('.menu-item[data-act="'+act+'"]').click(),act);
  await sleep(700);
  const after=await p.evaluate(SIG);
  const changed=JSON.stringify(before)!==JSON.stringify(after);
  out.details.push({label:'menu '+act, clicked:true, changed, before:before.sheetView+'/'+before.theme, after:after.sheetView+'/'+after.theme});
  if(!changed) out.noop.push('menu '+act);
  if(p.__errs.length) out.errors.push({label:'menu '+act, errs:p.__errs});
  await p.close();
}
console.log(JSON.stringify(out,null,1));
await b.close();})();
