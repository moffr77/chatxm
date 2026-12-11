const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots29'; fs.mkdirSync(S,{recursive:true});
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--hide-scrollbars','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear());
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
await sleep(700);
const acts=['settings','chats','saved','files','about'];
for (let i=0;i<acts.length;i++) {
  const act=acts[i];
  await p.evaluate(()=>{document.querySelector('#btn-menu').click();});
  await sleep(400);
  await p.evaluate(a=>{document.querySelector('.menu-item[data-act="'+a+'"]').click();},act);
  await sleep(500);
  await p.screenshot({path:S+'/0'+(i+1)+'-'+act+'.png'});
  await p.evaluate(()=>{document.querySelector('#sheet-mask').click();});
  await sleep(350);
}
console.log(JSON.stringify({errs}));
await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
