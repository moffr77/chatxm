const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`window.__fail=true;const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions')){if(window.__fail)return Promise.resolve(new Response(JSON.stringify({error:{message:'boom'}}),{status:503,headers:{'content-type':'application/json'}}));return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد بعد المحاولة التانية'}}]}),{status:200,headers:{'content-type':'application/json'}}));}if(s.includes('pollinations'))return Promise.reject(new TypeError('Failed to fetch'));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE);await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.evaluate(()=>localStorage.clear());await p.reload({waitUntil:'load'});await sleep(1700);
await p.evaluate(()=>window.__xm.send('سؤال هيفشل'));
await sleep(4000);
const before=await p.evaluate(()=>[...document.querySelectorAll('#msgs .msg')].map(m=>m.className));
await p.evaluate(()=>{window.__fail=false;});
const btnsN=await p.evaluate(()=>document.querySelectorAll('.msg.ai.err .mini').length);
await p.evaluate(()=>{const btns=[...document.querySelectorAll('.msg.ai.err .mini')];if(btns.length)btns[0].click();});
await sleep(4000);
const dbg=await p.evaluate((btnsN)=>({btnsN,dom:[...document.querySelectorAll('#msgs .msg')].map(m=>m.className+':'+m.innerText.replace(/\n/g,' ').slice(0,50)),toast:document.querySelector('#toast').textContent}),btnsN);
const after=await p.evaluate(()=>({msgs:[...document.querySelectorAll('#msgs .msg')].map(m=>m.className+':'+m.innerText.replace(/\n/g,' ').slice(0,40)),chats:window.__xm.chatList()}));
// regenerate via more sheet
const moreN=await p.evaluate(()=>document.querySelectorAll('.msg.ai .mini[data-act="more"]').length);
if(moreN){await p.evaluate(()=>{const m=document.querySelectorAll('.msg.ai .mini[data-act="more"]');m[m.length-1].click();});}
await sleep(400);
await p.evaluate(()=>{const rows=[...document.querySelectorAll('#dyn-sheet .menu-item')];const r=rows.find(x=>x.textContent.includes('اعمل الرد تاني'));if(r)r.click();});
await sleep(3500);
const regen=await p.evaluate(()=>({msgs:[...document.querySelectorAll('#msgs .msg')].map(m=>m.className+':'+m.innerText.replace(/\n/g,' ').slice(0,30)),chats:window.__xm.chatList()}));
console.log(JSON.stringify({before,dbg,after,moreN,regen,errs},null,1));
await b.close();})();
