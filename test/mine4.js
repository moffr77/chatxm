const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const S='/tmp/shots';
const BRIDGE=`window.__calls=[];window.ChatXmNative={platform:()=>'android',copy:t=>window.__calls.push(['copy',String(t).slice(0,30)]),share:t=>window.__calls.push(['share']),speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:(n,t)=>{window.__calls.push(['saveFile',n,t.length]);window.__savedFile&&window.__savedFile({ok:true,path:'/storage/emulated/0/Download/'+n});},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
async function mk(b,opts={}){
  const p=await b.newPage();
  await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,200))); p.on('console',m=>{if(m.type()==='error')errs.push('c:'+m.text().slice(0,200));});
  await p.evaluateOnNewDocument(BRIDGE);
  if(opts.setup) await p.evaluateOnNewDocument(opts.setup);
  await p.goto(URL,{waitUntil:'load'});
  await p.evaluate(()=>localStorage.clear());
  await p.reload({waitUntil:'load'});
  await sleep(1700);
  p.__errs=errs; return p;
}
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG','--disable-web-security']});
const R={};
{
  const p=await mk(b);
  const inp=await p.$('#img-input');
  await inp.uploadFile('/tmp/chatxm/assets/www/img/logo.png');
  await sleep(2500);
  R.preview=await p.evaluate(()=>({pv:!document.querySelector('#preview').hidden,src:(document.querySelector('#preview-img').src||'').slice(0,30),toast:document.querySelector('#toast').textContent}));
  await p.screenshot({path:S+'/d01-preview.png'});
  await p.evaluate(()=>{document.querySelector('#input').value='دي صورة إيه؟';document.querySelector('#input').dispatchEvent(new Event('input'));document.querySelector('#preview-send').click();});
  await sleep(14000);
  R.vision=await p.evaluate(()=>({msgs:[...document.querySelectorAll('#msgs .msg')].map(m=>m.className+':'+m.innerText.replace(/\n/g,' ').slice(0,60)),busy:document.querySelector('#btn-send').classList.contains('stop'),stored:(localStorage.getItem('xm.chats')||'').length}));
  await p.screenshot({path:S+'/d02-vision.png'});
  R.errsA=p.__errs;
  await p.close();
}
{
  const p=await mk(b);
  await p.evaluate(()=>{localStorage.setItem('xm.chats',JSON.stringify([{id:'z1',title:'محادثة قديمة',ts:Date.now()-86400000,model:'xm-smart',msgs:[{r:'user',c:'سؤال قديم',t:Date.now()-86400000},{r:'ai',c:'رد قديم',t:Date.now()-86400000}]}]));});
  await p.reload({waitUntil:'load'}); await sleep(1600);
  await p.evaluate(()=>{document.querySelector('#btn-menu').click();});
  await sleep(300);
  await p.evaluate(()=>document.querySelector('.menu-item[data-act="settings"]').click());
  await sleep(400);
  await p.evaluate(()=>document.querySelector('#btn-export').click());
  await sleep(600);
  R.export=await p.evaluate(()=>({calls:window.__calls.filter(c=>c[0]==='saveFile'),note:document.querySelector('#bk-note').textContent}));
  await p.screenshot({path:S+'/d03-export.png'});
  await p.close();
}
{
  const p=await mk(b);
  const msgs=[];for(let i=0;i<60;i++){msgs.push({r:'user',c:'سؤال رقم '+i+' عن الطقس',t:Date.now()-i*60000});msgs.push({r:'ai',c:'جواب رقم '+i+' فيه تفاصيل كتير عن الطقس في القاهرة.',t:Date.now()-i*60000});}
  await p.evaluate((ms)=>localStorage.setItem('xm.chats',JSON.stringify([{id:'big',title:'محادثة طويلة',ts:Date.now(),model:'xm-smart',msgs:ms}])),msgs);
  await p.reload({waitUntil:'load'}); await sleep(2000);
  R.longThread=await p.evaluate(()=>({rendered:document.querySelectorAll('#msgs .msg').length,jump:!document.querySelector('#jump-bar').hidden,toStart:!document.querySelector('#to-start').hidden}));
  await p.evaluate(()=>{document.querySelector('#btn-menu').click();});
  await sleep(300);
  await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click());
  await sleep(400);
  await p.evaluate(()=>{const s=document.querySelector('#chat-search');s.value='رقم 42';s.dispatchEvent(new Event('input'));});
  await sleep(400);
  R.search=await p.evaluate(()=>({rows:document.querySelectorAll('#chat-list .item').length,hit:(document.querySelector('#chat-list .d.hit')||{}).textContent||''}));
  await p.screenshot({path:S+'/d04-search.png'});
  await p.evaluate(()=>{const it=document.querySelector('#chat-list .item');if(it)it.click();});
  await sleep(900);
  R.jumpTo=await p.evaluate(()=>({flash:document.querySelectorAll('.msg.flash').length,scroll:document.querySelector('#msgs').scrollTop}));
  await p.evaluate(()=>{const b2=document.querySelector('#to-start');if(b2)b2.click();});
  await sleep(500);
  R.afterStart=await p.evaluate(()=>({rendered:document.querySelectorAll('#msgs .msg').length,scroll:document.querySelector('#msgs').scrollTop}));
  await p.screenshot({path:S+'/d05-longthread.png'});
  R.errsC=p.__errs;
  await p.close();
}
{
  const p=await mk(b);
  await p.evaluate(()=>{document.querySelector('#btn-newchat').click();});
  await sleep(300);
  await p.evaluate(()=>{document.querySelector('#btn-newchat').click();});
  await sleep(300);
  R.emptyChats=await p.evaluate(()=>window.__xm.chatList().length);
  await p.close();
}
console.log(JSON.stringify(R,null,1));
await b.close();
})();
