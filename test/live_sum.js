const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:360,height:640,deviceScaleFactor:1,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
// 34 messages, the facts sit at message 3
const msgs=[];
const seed=[
 ['user','اسم ابني يوسف وعمره ٧ سنين، ورقم الخزنة ٤٢٧'],
 ['ai','تمام، سجلت: يوسف ٧ سنين، والخزنة ٤٢٧.'],
 ['user','وعايز أعرف إزاي أنظم وقتي الصبح'],
 ['ai','جرب تبدأ بأصعب حاجة قبل القهوة.']
];
msgs.push({r:'user',c:'أهلاً',t:Date.now()-400000});
msgs.push({r:'ai',c:'أهلاً بيك',t:Date.now()-399000});
seed.forEach(([r,c],i)=>msgs.push({r,c,t:Date.now()-398000+i*1000}));
for(let i=0;i<30;i++) msgs.push({r:i%2?'ai':'user',c:(i%2?'رد عادي رقم ':'سؤال عادي رقم ')+i+' '+'كلمة '.repeat(14),t:Date.now()-380000+i*1000});
await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'ذاكرة',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(msgs)}}]));localStorage.setItem('xm.cur','c1');`);
await p.reload({waitUntil:'load'}); await sleep(1200);
// one message to trigger the summarizer
await p.type('#input','تمام');
await p.click('#btn-send');
let sum='';
for(let i=0;i<12;i++){ await sleep(5000); sum=await p.evaluate(()=>{const c=JSON.parse(localStorage.getItem('xm.chats'))[0]; return (c&&c.sum)||'';}); if(sum) break; }
console.log('SUMMARY:', sum);
// now ask about the early facts
await p.type('#input','اسم ابني إيه وعمره كام؟ ورقم الخزنة كام؟');
await p.click('#btn-send');
let ans='';
for(let i=0;i<14;i++){ await sleep(5000); ans=await p.evaluate(()=>{const bs=[...document.querySelectorAll('.msg.ai .bubble')]; return bs.length? bs[bs.length-1].innerText.trim():'';}); if(ans && ans.indexOf('رد عادي')<0 && ans!=='تمام') break; }
console.log('ANSWER:', ans);
await p.screenshot({path:'/tmp/final/sumtest.png'});
await b.close();
})();
