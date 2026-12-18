const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const S='/tmp/shots';
const BRIDGE=`window.__calls=[];window.ChatXmNative={platform:()=>'android',copy:t=>window.__calls.push(['copy',String(t).slice(0,30)]),share:t=>window.__calls.push(['share']),speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
async function mk(b,opts={}){
  const p=await b.newPage();
  await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160))); p.on('console',m=>{if(m.type()==='error')errs.push('c:'+m.text().slice(0,160));});
  await p.evaluateOnNewDocument(BRIDGE);
  if(opts.setup) await p.evaluateOnNewDocument(opts.setup);
  await p.goto(URL,{waitUntil:'load'});
  await sleep(1800);
  p.__errs=errs; return p;
}
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG','--disable-web-security']});
const R={};
{
  const p=await mk(b,{setup:`window.__slow=false;const of=window.fetch;window.fetch=function(u,o){if(window.__slow&&String(u).includes('/v1/chat/completions')){return new Promise(res=>setTimeout(()=>res(new Response(JSON.stringify({choices:[{message:{content:'رد متأخر جدا'}}]}),{status:200,headers:{'content-type':'application/json'}})),3000));}return of(u,o);};`});
  await p.evaluate(()=>{window.__slow=true;});
  await p.evaluate(()=>window.__xm.send('سؤال في المحادثة الأولى'));
  await sleep(300);
  await p.evaluate(()=>document.querySelector('#btn-newchat').click());
  await sleep(4500);
  R.newChatWhileBusy=await p.evaluate(()=>window.__xm.chatList().map(c=>({t:c.title,n:c.n})));
  R.newChatWhileBusyDom=await p.evaluate(()=>[...document.querySelectorAll('#msgs .msg')].map(m=>m.innerText.slice(0,40)));
  R.errs1=p.__errs;
  await p.close();
}
{
  const p=await mk(b);
  R.enterKey=await p.evaluate(()=>{
    const i=document.querySelector('#input'); i.value='سطر أول'; i.focus();
    const ev=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});
    i.dispatchEvent(ev);
    return {prevented:ev.defaultPrevented,val:i.value};
  });
  await p.close();
}
{
  const p=await mk(b,{setup:`window.ChatXmNative=undefined;Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true});`});
  await p.evaluate(()=>{localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'تست',ts:Date.now(),model:'xm-smart',msgs:[{r:'user',c:'مرحبا',t:Date.now()},{r:'ai',c:'رد تجريبي',t:Date.now()}]}]));});
  await p.reload({waitUntil:'load'}); await sleep(1800);
  await p.evaluate(()=>{const m=document.querySelectorAll('.msg.ai .mini[data-act="copy"]');m[m.length-1].click();});
  await sleep(300);
  R.copyNoBridge=await p.evaluate(()=>({toast:document.querySelector('#toast').textContent,on:document.querySelector('#toast').classList.contains('on')}));
  R.errs3=p.__errs;
  await p.close();
}
{
  const p=await mk(b,{setup:`localStorage.setItem('xm.settings',JSON.stringify({server:'',name:'محمد',instr:'',tts:true,egy:true,model:'xm-smart',theme:'dark',ttsRate:1}));`});
  await p.evaluate(()=>{document.querySelector('#btn-menu').click();});
  await sleep(400);
  await p.evaluate(()=>document.querySelector('.menu-item[data-act="settings"]').click());
  await sleep(500);
  R.switches=await p.evaluate(()=>[...document.querySelectorAll('.row-toggle')].filter(r=>r.querySelector('input')).map(r=>({label:r.querySelector('span').textContent.trim(),checked:r.querySelector('input').checked,swOn:r.querySelector('.switch')?r.querySelector('.switch').classList.contains('on'):null})));
  await p.screenshot({path:S+'/b01-settings-tts.png'});
  await p.close();
}
{
  const p=await mk(b);
  await p.evaluate(()=>{document.querySelector('#btn-model').click();});
  await sleep(400);
  await p.evaluate(()=>document.querySelector('.model-row[data-model="local"]').click());
  await sleep(400);
  R.localPill=await p.evaluate(()=>({lbl:document.querySelector('#model-lbl').textContent,toast:document.querySelector('#toast').textContent}));
  await p.close();
}
{
  const p=await mk(b,{setup:`const of=window.fetch;window.fetch=function(u,o){if(String(u).includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({error:{message:'boom'}}),{status:500,headers:{'content-type':'application/json'}}));if(String(u).includes('pollinations'))return Promise.reject(new TypeError('Failed to fetch'));return of(u,o);};`});
  await p.evaluate(()=>window.__xm.send('سؤال يفشل'));
  await sleep(6000);
  R.err500=await p.evaluate(()=>({msgs:[...document.querySelectorAll('#msgs .msg')].map(m=>m.innerText.replace(/\n/g,' | ').slice(0,90)),busy:document.querySelector('#btn-send').classList.contains('stop')}));
  await p.screenshot({path:S+'/b02-error.png'});
  await p.close();
}
{
  const p=await mk(b,{setup:`window.fetch=function(){return Promise.reject(new TypeError('Failed to fetch'));};`});
  await p.evaluate(()=>window.__xm.send('سؤال من غير نت'));
  await sleep(4000);
  R.offline=await p.evaluate(()=>({msgs:[...document.querySelectorAll('#msgs .msg')].map(m=>m.innerText.replace(/\n/g,' | ').slice(0,90)),busy:document.querySelector('#btn-send').classList.contains('stop'),progress:!document.querySelector('#progress').hidden}));
  await p.screenshot({path:S+'/b03-offline.png'});
  await p.close();
}
{
  const p=await mk(b);
  const long='هذا نص طويل جدا للتجربة. '.repeat(120);
  R.longLen=long.length;
  await p.evaluate((t)=>window.__xm.send(t),long);
  await sleep(1500);
  R.longState=await p.evaluate(()=>({busy:document.querySelector('#btn-send').classList.contains('stop'),msgs:document.querySelectorAll('#msgs .msg').length}));
  await p.screenshot({path:S+'/b04-longmsg.png'});
  await sleep(14000);
  R.longAfter=await p.evaluate(()=>[...document.querySelectorAll('#msgs .msg')].map(m=>m.innerText.replace(/\n/g,' | ').slice(0,70)));
  await p.close();
}
{
  const p=await mk(b);
  R.imgIntent=await p.evaluate(()=>['اعملي صورة لمقهى اسمه نجمة','عايز صورة قطة','اعمل خطة لمشروع','اشرح الفرق بين الصورة والفيديو','لوجو ايه اللي يناسب مقهى؟','ارسم لي بيت صغير','عاوز صور من الرحلة دي','صورة'].map(t=>[t,JSON.stringify(window.__xm.imageRequest(t))]));
  await p.close();
}
console.log(JSON.stringify(R,null,1));
await b.close();
})();
