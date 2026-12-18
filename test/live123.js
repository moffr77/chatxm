const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:(t)=>{window.__copied=t&&t.slice(0,30)},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,140)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,140));});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.evaluate(()=>localStorage.clear());await p.reload({waitUntil:'load'});await sleep(1800);
await p.evaluate(()=>window.__xm.send('ازي حالك يسطا عاوز اعرف ٣ حاجات الاول ايه عاصمه مصر وتاني اكبر مدينه وتالت اشهر اكل فيها'));
let done=false;
for(let i=0;i<45;i++){await sleep(1000);const st=await p.evaluate(()=>({busy:document.querySelector('#btn-send').classList.contains('stop'),ai:document.querySelectorAll('.msg.ai .bubble').length}));if(!st.busy&&st.ai){done=true;break;}}
const ans=await p.evaluate(()=>{const n=document.querySelectorAll('.msg.ai .bubble');return n.length?n[n.length-1].innerText:'';});
await p.evaluate(()=>window.__xm.send('انا اسمي محمد وبشتغل مطور تطبيقات في مصر'));
for(let i=0;i<40;i++){await sleep(1000);const st=await p.evaluate(()=>({busy:document.querySelector('#btn-send').classList.contains('stop')}));if(!st.busy)break;}
await sleep(3000);
const facts=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.facts')||'[]'));
await p.screenshot({path:'/tmp/final/m01-live.png'});
console.log(JSON.stringify({done,ans:ans.slice(0,300),facts:facts.map(f=>f.k+':'+f.v),errs},null,1));
await b.close();})();
