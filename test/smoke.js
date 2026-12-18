const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{},localStatus:()=>'{"have":false,"running":false,"tier":"","size":0,"ram":0,"progress":-1}',localStart:()=>{},localDownload:()=>{},localDelete:()=>{},localStop:()=>{}};`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'تمام يا محمد، أنا جاهز.'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[];p.on('pageerror',e=>errs.push('PE:'+String(e).slice(0,120)));p.on('console',m=>{if(m.type()==='error')errs.push('C:'+m.text().slice(0,120));});
await p.evaluateOnNewDocument(BRIDGE);await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.evaluate(()=>localStorage.clear());
await p.reload({waitUntil:'load'});await sleep(1800);
const out={};
// every menu row
for(const act of ['chats','theme','memory','saved','files','settings','about']){
  await p.evaluate(()=>document.querySelector('#btn-menu').click());await sleep(350);
  await p.evaluate((a)=>document.querySelector('.menu-item[data-act="'+a+'"]').click(),act);await sleep(400);
  out[act]=await p.evaluate(()=>[...document.querySelectorAll('.sheet-view.on')].map(v=>v.dataset.view).join(','));
  await p.evaluate(()=>window.__xm.closeSheets());await sleep(150);
}
// send + tools
await p.evaluate(()=>window.__xm.send('إزيك يا محمد'));
await sleep(1800);
out.reply=await p.evaluate(()=>{const n=document.querySelectorAll('.msg.ai .bubble');return n.length?n[n.length-1].innerText:'';});
out.tools=await p.evaluate(()=>[...document.querySelectorAll('.msg.ai .mini')].map(x=>x.textContent.trim()));
await p.evaluate(()=>{const m=document.querySelectorAll('.msg.ai .mini[data-act="speak"]');m[m.length-1].click();});
await sleep(300);
out.toast=await p.evaluate(()=>document.querySelector('#toast').textContent);
// backup + settings save
await p.evaluate(()=>{document.querySelector('#btn-menu').click();});await sleep(300);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="settings"]').click());await sleep(400);
await p.evaluate(()=>{const n=document.querySelector('#set-name');n.value='محمد';document.querySelector('#btn-save-settings').click();});
await sleep(500);
out.saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.settings')).name);
out.errs=errs;
console.log(JSON.stringify(out,null,1));
await b.close();})();
