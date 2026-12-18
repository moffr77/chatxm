const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
// SSE mock: 6 chunks, 350ms apart
const SSE=`window.__chunks=0;const of=window.fetch;window.fetch=function(u,o){
 const s=String(u);
 if(s.includes('/v1/chat/completions')&&o&&String(o.body||'').includes('"stream":true')){
   const parts=['أهلاً ','يا ','محمد! ','دي ','إجابة ','حلوة.'];
   const enc=new TextEncoder();
   const stream=new ReadableStream({async start(c){
     for(const p of parts){ window.__chunks++; c.enqueue(enc.encode('data: '+JSON.stringify({choices:[{delta:{content:p}}]})+'\\n\\n')); await new Promise(r=>setTimeout(r,350)); }
     c.enqueue(enc.encode('data: [DONE]\\n\\n')); c.close();
   }});
   return Promise.resolve(new Response(stream,{status:200,headers:{'content-type':'text/event-stream'}}));
 }
 if(s.includes('/v1/chat/completions')){
   return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد عادي'}}]}),{status:200,headers:{'content-type':'application/json'}}));
 }
 return of(u,o);
};`;
async function mk(b,setup){
  const p=await b.newPage();
  await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
  await p.evaluateOnNewDocument(BRIDGE);
  await p.evaluateOnNewDocument(SSE);
  if(setup) await p.evaluateOnNewDocument(setup);
  await p.goto(URL,{waitUntil:'load'});
  await p.evaluate(()=>localStorage.clear());
  await p.reload({waitUntil:'load'});
  await sleep(1500);
  p.__errs=errs;return p;
}
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security','--lang=ar-EG']});
const R={};
// 1 + 2: send, measure streaming, reload, check persistence
{
  const p=await mk(b);
  await p.evaluate(()=>{const i=document.querySelector('#input');i.value='عايز رد سريع';i.dispatchEvent(new Event('input'));document.querySelector('#btn-send').click();});
  const t0=Date.now(); let firstAt=null, lastLen=0, growth=0;
  for(let i=0;i<40;i++){
    await sleep(120);
    const len=await p.evaluate(()=>{const m=[...document.querySelectorAll('#msgs .msg.ai')];const l=m[m.length-1];return l?l.innerText.length:0;});
    if(firstAt===null && len>0) firstAt=Date.now()-t0;
    if(len>lastLen){ growth++; lastLen=len; }
    const busy=await p.evaluate(()=>document.querySelector('#btn-send').classList.contains('stop'));
    if(!busy && firstAt!==null && len>5) break;
  }
  R.streaming={firstTokenMs:firstAt, growthSteps:growth, finalLen:lastLen, chunks:await p.evaluate(()=>window.__chunks)};
  await p.reload({waitUntil:'load'}); await sleep(1600);
  R.afterReload=await p.evaluate(()=>({msgs:document.querySelectorAll('#msgs .msg').length, text:document.body.innerText.includes('حلوة'), chats:JSON.parse(localStorage.getItem('xm.chats')||'[]').length}));
  // new chat
  await p.evaluate(()=>document.querySelector('#btn-newchat').click()); await sleep(600);
  R.newChat=await p.evaluate(()=>({msgs:document.querySelectorAll('#msgs .msg').length, chats:JSON.parse(localStorage.getItem('xm.chats')||'[]').length, hero:!!document.querySelector('#chat-empty:not(.hide)')}));
  // back to old chat via menu
  await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(350);
  await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click()); await sleep(600);
  R.chatList=await p.evaluate(()=>[...document.querySelectorAll('#chat-list .list-item, #chat-list > *')].map(e=>e.innerText.replace(/\n/g,' ').slice(0,40)).slice(0,5));
  await p.evaluate(()=>{const it=document.querySelector('#chat-list .list-item');if(it)it.click();}); await sleep(800);
  R.backToOld=await p.evaluate(()=>({msgs:document.querySelectorAll('#msgs .msg').length}));
  R.errs1=p.__errs;
  await p.close();
}
// 3: 50 messages
{
  const many=[]; for(let i=0;i<50;i++) many.push({r:i%2?'ai':'user',c:(i%2?'رد ':'سؤال ')+i+' '+('كلمة '.repeat(20)),t:Date.now()-50000+i*100});
  const p=await mk(b,`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة طويلة',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(many)}}]));localStorage.setItem('xm.cur','c1');`);
  await p.evaluate(()=>{window.__sent=null;const of=window.fetch;window.fetch=function(u,o){if(String(u).includes('/v1/chat/completions')&&o&&o.body){try{window.__sent=JSON.parse(o.body);}catch(e){}}return of(u,o);};});
  const t0=Date.now();
  await p.evaluate(()=>{const i=document.querySelector('#input');i.value='كمّل';i.dispatchEvent(new Event('input'));document.querySelector('#btn-send').click();});
  await sleep(3000);
  R.long={renderMs:Date.now()-t0, rendered:await p.evaluate(()=>document.querySelectorAll('#msgs .msg').length), jumpBar:await p.evaluate(()=>{const j=document.querySelector('#jump-bar');return j?!j.hidden:false;})};
  const sent=await p.evaluate(()=>window.__sent);
  if(sent){ R.long.sentMessages=sent.messages.length; R.long.sentChars=JSON.stringify(sent.messages).length; R.long.hasDigest=sent.messages.some(m=>String(m.content).includes('سياق أقدم')); }
  R.errs3=p.__errs;
  await p.close();
}
console.log(JSON.stringify(R,null,1));
await b.close();
})();
