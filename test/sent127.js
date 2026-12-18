const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`window.__sent=[];const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions')){try{window.__sent.push(JSON.parse(o.body));}catch(e){}
  return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد'}}]}),{status:200,headers:{'content-type':'application/json'}}));}return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const many=[]; for(let i=0;i<50;i++) many.push({r:i%2?'ai':'user',c:(i%2?'رد ':'سؤال ')+i,t:Date.now()-50000+i*100});
const p=await b.newPage();
await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto(URL,{waitUntil:'load'}); await p.evaluate(()=>localStorage.clear());
await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'طويلة',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(many)}}]));localStorage.setItem('xm.cur','c1');`);
await p.reload({waitUntil:'load'}); await sleep(1600);
await p.evaluate(()=>{const i=document.querySelector('#input');i.value='كمّل';i.dispatchEvent(new Event('input'));document.querySelector('#btn-send').click();});
await sleep(2500);
const s=await p.evaluate(()=>window.__sent);
console.log('calls',s.length);
s.forEach((c,i)=>{const m=c.messages||[];const j=JSON.stringify(m);console.log('call'+i,'model',c.model,'n',m.length,'chars',j.length,'digest',j.includes('سياق أقدم'),'sysCount',m.filter(x=>x.role==='system').length);});
const main=s.find(c=>!(c.messages||[]).some(m=>String(m.content).startsWith('لخّص المحادثة')));
if(main){console.log(main.messages.map(x=>x.role+':'+String(x.content).slice(0,50).replace(/\n/g,' ')).join('\n'));}
await p.evaluate(()=>document.querySelector('#btn-newchat').click()); await sleep(600);
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(300);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="chats"]').click()); await sleep(600);
const items=await p.evaluate(()=>[...document.querySelectorAll('#chat-list .item')].map(e=>e.innerText.replace(/\n/g,' ').slice(0,40)));
console.log('items',JSON.stringify(items));
await p.evaluate(()=>{const it=document.querySelector('#chat-list .item');if(it)it.click();}); await sleep(900);
console.log('afterSwitch msgs', await p.evaluate(()=>document.querySelectorAll('#msgs .msg').length));
await b.close();
})();
