const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`window.__hits=[];const of=window.fetch;window.fetch=function(u,o){const s=String(u);window.__hits.push(s.slice(0,70));if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'ملخص تجريبي: الملف اتقرا تمام.'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();
await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,200)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200));});
await p.evaluateOnNewDocument(BRIDGE);
await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.evaluate(()=>localStorage.clear());
await p.reload({waitUntil:'load'});
await sleep(1700);
const inp=await p.$('#file-input');
await inp.uploadFile('/tmp/files/test.docx');
for(let i=0;i<14;i++){
  await sleep(700);
  const st=await p.evaluate(()=>({dom:document.querySelectorAll('#msgs .msg').length,n:window.__xm.chatList()[0].n,busy:document.querySelector('#btn-send').classList.contains('stop'),toast:document.querySelector('#toast').textContent,hits:window.__hits.slice(-4),prog:!document.querySelector('#progress').hidden,plabel:document.querySelector('#progress-label').textContent}));
  console.log(i,JSON.stringify(st));
}
await p.screenshot({path:'/tmp/shots/f01-file.png'});
console.log('errs',JSON.stringify(errs));
await b.close();})();
