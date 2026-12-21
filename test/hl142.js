const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.__saved=null;window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},savePdf:()=>{},printHtml:()=>{},saveImage:(d,n)=>{window.__saved={n,len:d.length};},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(600);
await p.evaluate(()=>{localStorage.clear();localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة الدولار',ts:Date.now(),msgs:[{r:'user',c:'سعر الدولار النهاردة كام؟'},{r:'ai',c:'الدولار استقر عند 54.22 جنيه، والدولار في البنك المركزي النهاردة.'},{r:'ai',c:'الدولار تاني في جملة تالتة.'}]}]));});
await p.reload({waitUntil:'load'}); await sleep(1400);
const R={};
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(200);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="find"]').click()); await sleep(300);
await p.evaluate(()=>{const i=document.getElementById('find-input'); i.value='الدولار'; i.dispatchEvent(new Event('input',{bubbles:true}));}); await sleep(500);
R.marks = await p.evaluate(()=>({count:document.querySelectorAll('#msgs mark.hit-word').length, sample:[...document.querySelectorAll('#msgs mark.hit-word')].slice(0,3).map(m=>m.textContent), hits:document.querySelectorAll('.msg.hit').length}));
await p.evaluate(()=>document.getElementById('find-close').click()); await sleep(400);
R.afterClose = await p.evaluate(()=>({marks:document.querySelectorAll('#msgs mark.hit-word').length, hits:document.querySelectorAll('.msg.hit').length}));
// save image button
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(200);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="export"]').click()); await sleep(300);
R.buttons = await p.evaluate(()=>[...document.querySelectorAll('.sheet-view[data-view="export"] .btn')].map(x=>x.textContent.trim()));
await p.evaluate(()=>document.querySelector('#exp-imgsave').click()); await sleep(700);
R.savedImg = await p.evaluate(()=>window.__saved);
R.errs=errs;
console.log(JSON.stringify(R,null,1));
await b.close();
})();
