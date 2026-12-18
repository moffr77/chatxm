const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,140)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,140));});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.evaluate(()=>localStorage.clear());await p.reload({waitUntil:'load'});await sleep(1800);
await p.evaluate(()=>window.__xm.send('اكتب لي ٣ نصائح قصيرة للمذاكرة'));
let done=false;
for(let i=0;i<40;i++){await sleep(1000);const st=await p.evaluate(()=>({busy:document.querySelector('#btn-send').classList.contains('stop'),ai:document.querySelectorAll('.msg.ai .bubble').length}));if(!st.busy&&st.ai){done=true;break;}}
const out=await p.evaluate(()=>{const n=document.querySelectorAll('.msg.ai .bubble');return {reply:n.length?n[n.length-1].innerText.slice(0,220):'',chats:window.__xm.chatList()};});
await p.screenshot({path:'/tmp/final/g10-live.png'});
console.log(JSON.stringify({done,out,errs},null,1));
await b.close();})();
