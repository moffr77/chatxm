const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots'; fs.mkdirSync(S,{recursive:true});
const URL='file:///tmp/chatxm/assets/www/index.html';
const BRIDGE=`
window.__calls=[];
window.ChatXmNative={
  platform:()=> 'android',
  copy:(t)=>{window.__calls.push(['copy',String(t).slice(0,40)]);},
  share:(t)=>{window.__calls.push(['share',String(t).slice(0,40)]);},
  speak:(t,l)=>{window.__calls.push(['speak',String(t).slice(0,40)]);},
  speakQueued:()=>{}, stopSpeak:()=>{}, setRate:()=>{},
  ttsStatus:()=> 'ar',
  listen:()=>{window.__calls.push(['listen']);},
  saveFile:(n,t)=>{window.__calls.push(['saveFile',n]);window.__savedFile&&window.__savedFile({ok:true,path:'/storage/Download/'+n});},
  saveImage:(d,n)=>{window.__calls.push(['saveImage',n]);},
  shareImage:(d,n)=>{window.__calls.push(['shareImage',n]);},
  openTtsSettings:()=>{}, openVoiceSettings:()=>{}
};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',
  args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG','--font-render-hinting=none','--disable-web-security']});
const p=await b.newPage();
await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[];
p.on('console',m=>{if(m.type()==='error')errs.push('console:'+m.text().slice(0,200));});
p.on('pageerror',e=>errs.push('pageerror:'+String(e).slice(0,200)));
await p.evaluateOnNewDocument(BRIDGE);
await p.goto(URL,{waitUntil:'load'});
await sleep(250);
await p.screenshot({path:S+'/a01-splash.png'});
await sleep(1500);
await p.screenshot({path:S+'/a02-empty.png'});
const out={errs};
// send a real message
await p.evaluate(()=>window.__xm.send('اكتب جملة واحدة قصيرة عن القاهرة'));
await sleep(1500);
await p.screenshot({path:S+'/a03-streaming.png'});
let done=false;
for(let i=0;i<40;i++){await sleep(700);const st=await p.evaluate(()=>({busy:document.querySelector('#btn-send').classList.contains('stop'),ai:document.querySelectorAll('.msg.ai').length}));if(!st.busy&&st.ai>0){done=true;break;}}
out.replyDone=done;
await sleep(400);
await p.screenshot({path:S+'/a04-reply.png'});
out.lastReply=await p.evaluate(()=>{const n=document.querySelectorAll('.msg.ai .bubble');return n.length?n[n.length-1].innerText.slice(0,300):'';});
out.calls0=await p.evaluate(()=>window.__calls);
// copy button
await p.evaluate(()=>{const m=document.querySelectorAll('.msg.ai .mini[data-act="copy"]');m[m.length-1].click();});
await sleep(300);
out.callsAfterCopy=await p.evaluate(()=>window.__calls);
out.toast=await p.evaluate(()=>{const t=document.querySelector('#toast');return t.classList.contains('on')?t.textContent:'';});
// menu sheet
await p.evaluate(()=>document.querySelector('#btn-menu').click());
await sleep(500);
await p.screenshot({path:S+'/a05-menu.png'});
// chats sheet
await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click());
await sleep(500);
await p.screenshot({path:S+'/a06-chats.png'});
await p.evaluate(()=>window.__xm.closeSheets());
await sleep(300);
// settings sheet
await p.evaluate(()=>{document.querySelector('#btn-menu').click();});
await sleep(400);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="settings"]').click());
await sleep(500);
await p.screenshot({path:S+'/a07-settings.png'});
await p.evaluate(()=>window.__xm.closeSheets());
// model sheet
await p.evaluate(()=>document.querySelector('#btn-model').click());
await sleep(500);
await p.screenshot({path:S+'/a08-model.png'});
await p.evaluate(()=>window.__xm.closeSheets());
// light theme
await p.evaluate(()=>{document.querySelector('#btn-menu').click();});
await sleep(400);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="theme"]').click());
await sleep(200);
await p.evaluate(()=>window.__xm.closeSheets());
await sleep(400);
await p.screenshot({path:S+'/a09-light.png'});
out.theme=await p.evaluate(()=>document.documentElement.getAttribute('data-theme'));
console.log(JSON.stringify(out,null,1));
await b.close();
})();
