const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const S='/tmp/shots';
const BRIDGE=`window.__calls=[];window.ChatXmNative={platform:()=>'android',copy:t=>window.__calls.push(['copy',String(t).slice(0,30)]),share:t=>window.__calls.push(['share']),speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
async function mk(b,opts={}){
  const p=await b.newPage();
  await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,200))); p.on('console',m=>{if(m.type()==='error')errs.push('c:'+m.text().slice(0,200));});
  await p.evaluateOnNewDocument(BRIDGE);
  if(opts.setup) await p.evaluateOnNewDocument(opts.setup);
  await p.goto(URL,{waitUntil:'load'});
  await p.evaluate(()=>localStorage.clear());
  await p.reload({waitUntil:'load'});
  await sleep(1800);
  p.__errs=errs; return p;
}
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG','--disable-web-security']});
const R={};
// 1 new chat while busy
{
  const p=await mk(b,{setup:`window.__slow=false;const of=window.fetch;window.fetch=function(u,o){if(window.__slow&&String(u).includes('/v1/chat/completions')){return new Promise(res=>setTimeout(()=>res(new Response(JSON.stringify({choices:[{message:{content:'رد متأخر'}}]}),{status:200,headers:{'content-type':'application/json'}})),1500));}return of(u,o);};`});
  await p.evaluate(()=>{window.__slow=true;});
  await p.evaluate(()=>window.__xm.send('سؤال أول'));
  await sleep(200);
  await p.evaluate(()=>document.querySelector('#btn-newchat').click());
  await sleep(9000);
  R.busySwitch={chats:await p.evaluate(()=>window.__xm.chatList().map(c=>({t:c.title,n:c.n,unread:c.unread}))),
    dom:await p.evaluate(()=>[...document.querySelectorAll('#msgs .msg')].length),
    toast:await p.evaluate(()=>{const t=document.querySelector('#toast');return t.classList.contains('on')?t.textContent:'';}),
    errs:p.__errs};
  await p.screenshot({path:S+'/c01-after-switch.png'});
  // open chats sheet to see the dot
  await p.evaluate(()=>{document.querySelector('#btn-menu').click();});
  await sleep(400);
  await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click());
  await sleep(500);
  R.dots=await p.evaluate(()=>document.querySelectorAll('#chat-list .dot').length);
  await p.screenshot({path:S+'/c02-chats-dot.png'});
  await p.close();
}
// 2 enter key
{
  const p=await mk(b);
  R.enterKey=await p.evaluate(()=>{const i=document.querySelector('#input');i.value='سطر';i.focus();
    const ev=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});i.dispatchEvent(ev);
    return {prevented:ev.defaultPrevented,val:i.value};});
  await p.close();
}
// 3 copy paths
{
  const p=await mk(b,{setup:`window.ChatXmNative=undefined;Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true});`});
  await p.evaluate(()=>{localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'تست',ts:Date.now(),model:'xm-smart',msgs:[{r:'user',c:'مرحبا',t:Date.now()},{r:'ai',c:'رد تجريبي',t:Date.now()}]}]));});
  await p.reload({waitUntil:'load'}); await sleep(1600);
  await p.evaluate(()=>{const m=document.querySelectorAll('.msg.ai .mini[data-act="copy"]');m[m.length-1].click();});
  await sleep(500);
  R.copyNoBridge=await p.evaluate(()=>({toast:document.querySelector('#toast').textContent,btn:[...document.querySelectorAll('.msg.ai .mini')].map(x=>x.textContent)}));
  await p.close();
}
// 4 switches + settings shot
{
  const p=await mk(b,{setup:`localStorage.setItem('xm.settings',JSON.stringify({server:'',name:'محمد',instr:'',tts:true,egy:true,model:'xm-smart',theme:'dark',ttsRate:1}));`});
  await p.evaluate(()=>{document.querySelector('#btn-menu').click();});
  await sleep(400);
  await p.evaluate(()=>document.querySelector('.menu-item[data-act="settings"]').click());
  await sleep(500);
  R.switches=await p.evaluate(()=>[...document.querySelectorAll('.row-toggle')].filter(r=>r.querySelector('input')).map(r=>({checked:r.querySelector('input').checked,on:r.querySelector('.switch').classList.contains('on')})));
  await p.screenshot({path:S+'/c03-settings.png'});
  await p.close();
}
// 5 local model
{
  const p=await mk(b);
  await p.evaluate(()=>document.querySelector('#btn-model').click());
  await sleep(400);
  await p.screenshot({path:S+'/c04-model.png'});
  await p.evaluate(()=>document.querySelector('.model-row[data-model="local"]').click());
  await sleep(400);
  R.local=await p.evaluate(()=>({lbl:document.querySelector('#model-lbl').textContent,toast:document.querySelector('#toast').textContent}));
  await p.close();
}
// 6 error + long message + toast look
{
  const p=await mk(b,{setup:`const of=window.fetch;window.fetch=function(u,o){if(String(u).includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({error:{message:'boom'}}),{status:500,headers:{'content-type':'application/json'}}));if(String(u).includes('pollinations'))return Promise.reject(new TypeError('Failed to fetch'));return of(u,o);};`});
  await p.evaluate(()=>window.__xm.send('سؤال يفشل'));
  await sleep(5000);
  R.err=await p.evaluate(()=>({cls:[...document.querySelectorAll('#msgs .msg')].map(m=>m.className),txt:document.querySelector('#msgs .msg.ai.err')?document.querySelector('#msgs .msg.ai.err').innerText.replace(/\n/g,' | '):''}));
  await p.screenshot({path:S+'/c05-error.png'});
  await p.close();
}
{
  const p=await mk(b);
  const long='ده نص طويل جدا للتجربة عشان نشوف شكل الرسالة الطويلة في الشات. '.repeat(60);
  await p.evaluate((t)=>window.__xm.send(t),long);
  await sleep(1200);
  R.long=await p.evaluate(()=>({long:!!document.querySelector('.msg.me .bubble.long'),more:!!document.querySelector('.readmore')}));
  await p.screenshot({path:S+'/c06-long.png'});
  await p.evaluate(()=>{const r=document.querySelector('.readmore');if(r)r.click();});
  await sleep(300);
  R.longOpen=await p.evaluate(()=>({open:!!document.querySelector('.msg.me .bubble.long.open'),label:document.querySelector('.readmore').textContent}));
  await p.close();
}
// 7 toast styling screenshot
{
  const p=await mk(b);
  await p.evaluate(()=>{document.querySelector('#btn-send').click();});
  await sleep(400);
  await p.screenshot({path:S+'/c07-toast.png'});
  R.toastStyle=await p.evaluate(()=>{const t=document.querySelector('#toast');const c=getComputedStyle(t);return {bg:c.backgroundColor,color:c.color,top:c.top};});
  await p.close();
}
console.log(JSON.stringify(R,null,1));
await b.close();
})();
