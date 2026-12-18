const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:360,height:640,deviceScaleFactor:1,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.evaluateOnNewDocument(`
 window.__poll=[];
 const of=window.fetch;
 window.fetch=function(u,o){
   const s=String(u);
   if(s.includes('/v1/chat/completions')) return Promise.reject(new TypeError('Failed to fetch'));
   if(s.includes('pollinations')){ try{window.__poll.push(JSON.parse(o.body));}catch(e){} return Promise.reject(new TypeError('Failed to fetch')); }
   return of(u,o);
 };`);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
const msgs=[]; for(let i=0;i<26;i++) msgs.push({r:i%2?'ai':'user',c:(i%2?'رد ':'سؤال ')+i+' '+'كلمة '.repeat(10),t:Date.now()-60000+i*100});
await p.evaluate(`localStorage.setItem('xm.name','محمد');localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'ت',ts:Date.now(),model:'xm-smart',sum:'ملخص قديم: اتكلمنا عن شغل السيارات واسم الشركة النور.',sumAt:20,msgs:${JSON.stringify(msgs)}}]));localStorage.setItem('xm.cur','c1');`);
await p.reload({waitUntil:'load'}); await sleep(1300);
await p.type('#input','اختبار');
await p.click('#btn-send');
await sleep(3000);
const out=await p.evaluate(()=>{
  const b=(window.__poll||[])[0]||{};
  const m=b.messages||[];
  return {model:b.model, count:m.length, chars:JSON.stringify(b).length,
    roles:m.map(x=>x.role).join(','),
    hasName: JSON.stringify(m).includes('محمد'),
    hasSummary: JSON.stringify(m).includes('النور'),
    system0: (m[0]||{}).content ? String(m[0].content).slice(0,200) : '',
    sysLens: m.filter(x=>x.role==='system').map(x=>String(x.content).length)};
});
console.log(JSON.stringify(out,null,1));
await b.close();
})();
