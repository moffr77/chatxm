const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.__calls=[];window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:(d,n)=>window.__calls.push(['saveImage',n]),shareImage:(d,n)=>window.__calls.push(['shareImage',n]),openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.evaluate(()=>{
  const px='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  localStorage.setItem('xm.chats',JSON.stringify([{id:'i1',title:'صورة',ts:Date.now(),model:'xm-smart',msgs:[
    {r:'user',c:'اعملي صورة قطة',t:Date.now()-2000},
    {r:'ai',c:'الصورة اللي طلبتها: قطة',img:px,prompt:'قطة',t:Date.now()-1000}]}]));
});
await p.reload({waitUntil:'load'});await sleep(1800);
const out=await p.evaluate(()=>({btns:[...document.querySelectorAll('.msg.ai .mini')].map(x=>x.textContent.trim()),img:document.querySelectorAll('.msg.ai .bubble-img img').length}));
await p.evaluate(()=>{const b2=[...document.querySelectorAll('.msg.ai .mini')].find(x=>x.textContent.includes('احفظ'));if(b2)b2.click();});
await sleep(800);
out.calls=await p.evaluate(()=>window.__calls);
out.errs=errs;
await p.screenshot({path:'/tmp/final/g09-imgmsg.png'});
console.log(JSON.stringify(out));
await b.close();})();
