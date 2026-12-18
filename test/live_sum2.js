const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:360,height:640,deviceScaleFactor:1,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(800);
const msgs=[];
msgs.push({r:'user',c:'أهلاً',t:Date.now()-600000});
msgs.push({r:'ai',c:'أهلاً بيك',t:Date.now()-599000});
msgs.push({r:'user',c:'اسم ابني يوسف وعمره ٧ سنين، ورقم الخزنة ٤٢٧',t:Date.now()-598000});
msgs.push({r:'ai',c:'تمام سجلت.',t:Date.now()-597000});
for(let i=0;i<68;i++) msgs.push({r:i%2?'ai':'user',c:(i%2?'رد ':'سؤال ')+i+' '+'كلمة '.repeat(14),t:Date.now()-590000+i*1000});
await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'ذاكرة',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(msgs)}}]));localStorage.setItem('xm.cur','c1');`);
await p.reload({waitUntil:'load'}); await sleep(1000);
await sleep(1500); await p.evaluate(()=>{const t=document.querySelector('#input'); t.value='تمام'; t.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
let sum=''; for(let i=0;i<10;i++){ await sleep(5000); sum=await p.evaluate(()=>{const c=JSON.parse(localStorage.getItem('xm.chats'))[0]; return (c&&c.sum)||'';}); if(sum) break; }
console.log('SUMMARY2:', sum.replace(/\n/g,' / '));
await p.evaluate(()=>{const t=document.querySelector('#input'); t.value='اسم ابني إيه ورقم الخزنة كام؟'; t.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
let ans=''; for(let i=0;i<14;i++){ await sleep(5000); ans=await p.evaluate(()=>{const bs=[...document.querySelectorAll('.msg.ai .bubble')]; return bs.length? bs[bs.length-1].innerText.trim():'';}); if(ans && ans.indexOf('رد ')!=0 && ans!=='تمام') break; }
console.log('ANSWER2:', ans);
await b.close();
})();
