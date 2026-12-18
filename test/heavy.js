const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,100)));
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
// 400-message chat, then "أول المحادثة" which renders every message
const msgs=[]; for(let i=0;i<400;i++) msgs.push({r:i%2?'ai':'user',c:'**رد** '+i+' '+'كلمة '.repeat(10)+'\n\n- نقطة\n- نقطة',t:Date.now()-400000+i*1000});
await p.evaluate((m)=>localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'ضخمة',ts:Date.now(),model:'xm-smart',msgs:m}])),msgs);
await p.evaluate(()=>localStorage.setItem('xm.cur','c1'));
await p.reload({waitUntil:'load'}); await sleep(1500);
const t0=await p.evaluate(()=>performance.now());
await p.evaluate(()=>{ const st=document.querySelector('#to-start'); if(st) st.click(); });
await p.waitForFunction(()=>document.querySelectorAll('.msg').length>300,{timeout:15000}).catch(()=>{});
const showAll=await p.evaluate((t0)=>({ms:Math.round(performance.now()-t0), msgs:document.querySelectorAll('.msg').length, nodes:document.querySelectorAll('*').length}), t0);
// scroll through all of it
const scroll=await p.evaluate(async()=>{ const m=document.querySelector('#msgs'); const t=performance.now(); for(let i=0;i<60;i++){ m.scrollTop=(m.scrollHeight/60)*i; m.dispatchEvent(new Event('scroll')); await new Promise(r=>requestAnimationFrame(r)); } return Math.round(performance.now()-t); });
// 25 files + 40 facts in the sheets
await p.evaluate(()=>{
  const files=[]; for(let i=0;i<25;i++) files.push({id:'f'+i,name:'ملف '+i+'.pdf',size:1000*i,chars:500,text:'نص '.repeat(50),kind:'pdf',ts:Date.now()-i*1000});
  localStorage.setItem('xm.files', JSON.stringify(files));
  const facts=[]; for(let i=0;i<40;i++) facts.push({k:'معلومة '+i,v:'قيمة '+i});
  localStorage.setItem('xm.facts', JSON.stringify(facts));
});
await p.reload({waitUntil:'load'}); await sleep(1500);
const sheets={};
for(const v of ['files','memory','settings']){
  const t=await p.evaluate(()=>performance.now());
  await p.evaluate((v)=>window.__xm.openSheet(v), v); await sleep(50);
  sheets[v]=await p.evaluate((t)=>({ms:Math.round(performance.now()-t), items:document.querySelectorAll('.list .it, .row').length}), t);
  await p.evaluate(()=>window.__xm.closeSheets()); await sleep(150);
}
console.log(JSON.stringify({showAll, scroll60:scroll, sheets, errs},null,1));
await b.close();
})();
