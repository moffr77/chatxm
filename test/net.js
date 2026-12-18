const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const fails=[],errs=[],status=[];
p.on('requestfailed',r=>fails.push(r.url().slice(-40)+' '+(r.failure()||{}).errorText));
p.on('response',r=>{if(r.status()>=400)status.push(r.status()+' '+r.url().slice(-40));});
p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.evaluate(()=>localStorage.clear());await p.reload({waitUntil:'load'});await sleep(2000);
const imgState=await p.evaluate(()=>{const i=document.querySelector('#preview-img');return {hasSrc:!!i.getAttribute('src'),hidden:document.querySelector('#preview').hidden,natural:i.naturalWidth};});
// preview flow
const inp=await p.$('#img-input');
await inp.uploadFile('/tmp/chatxm/assets/www/img/logo.png');
await sleep(2500);
const afterUp=await p.evaluate(()=>({pv:!document.querySelector('#preview').hidden,src:(document.querySelector('#preview-img').src||'').slice(0,24),count:document.querySelector('#preview-count').textContent}));
await p.evaluate(()=>document.querySelector('#preview-x').click());
await sleep(400);
const afterClear=await p.evaluate(()=>({pv:document.querySelector('#preview').hidden,src:(document.querySelector('#preview-img').getAttribute('src')||'').slice(0,24)}));
console.log(JSON.stringify({fails,status,errs,imgState,afterUp,afterClear},null,1));
await b.close();})();
