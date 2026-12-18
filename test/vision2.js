const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.evaluate(()=>localStorage.clear());await p.reload({waitUntil:'load'});await sleep(1700);
const inp=await p.$('#img-input');
await inp.uploadFile('/tmp/chatxm/assets/www/img/logo.png');
await sleep(2500);
await p.evaluate(()=>{const i=document.querySelector('#input');i.value='دي صورة إيه؟';i.dispatchEvent(new Event('input'));document.querySelector('#preview-send').click();});
for(let i=0;i<45;i++){await sleep(1000);const st=await p.evaluate(()=>({busy:document.querySelector('#btn-send').classList.contains('stop')}));if(!st.busy)break;}
const out=await p.evaluate(()=>{const n=document.querySelectorAll('.msg.ai .bubble');return {ans:n.length?n[n.length-1].innerText.slice(0,160):'',imgMsg:document.querySelectorAll('.msg.me .bubble-img img').length};});
await p.screenshot({path:'/tmp/final/v2.png'});
console.log(JSON.stringify({...out,errs},null,1));
await b.close();})();
