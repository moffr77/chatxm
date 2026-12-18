const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const send=async(p,txt)=>{ await p.evaluate((t)=>{const i=document.querySelector('#input'); i.value=t; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();},txt); };
const lastAi=async(p)=>p.evaluate(()=>{const bs=[...document.querySelectorAll('.msg.ai .bubble')]; return bs.length? bs[bs.length-1].innerText.trim():'';});
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:360,height:640,deviceScaleFactor:1,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(800);
const msgs=[{r:'user',c:'أهلاً',t:Date.now()-900000},{r:'ai',c:'أهلاً بيك',t:Date.now()-899000},
 {r:'user',c:'اسم ابني يوسف وعمره ٧ سنين، ورقم الخزنة ٤٢٧',t:Date.now()-898000},{r:'ai',c:'تمام سجلت.',t:Date.now()-897000}];
for(let i=0;i<16;i++) msgs.push({r:i%2?'ai':'user',c:(i%2?'رد ':'سؤال ')+i+' '+'كلمة '.repeat(12),t:Date.now()-890000+i*1000});
await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'ذاكرة',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(msgs)}}]));localStorage.setItem('xm.cur','c1');`);
await p.reload({waitUntil:'load'}); await sleep(1200);
await send(p,'تمام');                       // summary #1 over the early part
let s1=''; for(let i=0;i<10;i++){ await sleep(5000); s1=await p.evaluate(()=>{const c=JSON.parse(localStorage.getItem('xm.chats'))[0]; return c.sum||'';}); if(s1) break; }
console.log('SUM1:', s1.replace(/\n/g,' / '));
// now grow the chat by 22 messages and summarize again (accumulation test)
await p.evaluate(()=>{const all=JSON.parse(localStorage.getItem('xm.chats')); const c=all[0]; for(let i=0;i<22;i++) c.msgs.push({r:i%2?'ai':'user',c:(i%2?'رد تاني ':'سؤال تاني ')+i+' '+'كلمة '.repeat(12),t:Date.now()-800000+i*1000}); localStorage.setItem('xm.chats',JSON.stringify(all));});
await p.reload({waitUntil:'load'}); await sleep(1200);
await send(p,'طيب');                        // summary #2 (should carry forward)
let s2=''; for(let i=0;i<10;i++){ await sleep(5000); s2=await p.evaluate(()=>{const c=JSON.parse(localStorage.getItem('xm.chats'))[0]; return c.sum||'';}); if(s2 && s2!==s1) break; }
console.log('SUM2:', s2.replace(/\n/g,' / '));
await send(p,'اسم ابني إيه وعمره كام؟ ورقم الخزنة كام؟');
let ans=''; for(let i=0;i<12;i++){ await sleep(5000); ans=await lastAi(p); if(ans && !/^رد/.test(ans) && ans!=='طيب' && ans!=='تمام') break; }
console.log('ANSWER:', ans);
await p.screenshot({path:'/tmp/final/sumtest2.png'});
await b.close();
})();
