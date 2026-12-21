const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`(function(){var of=window.fetch;window.fetch=function(u,o){var s=String(u);if(s.indexOf('/v1/chat/completions')<0)return of(u,o);
 return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد قصير للاختبار'}}]}),{status:200,headers:{'content-type':'application/json'}}));};})();`;
const SWEEP=`(function(){
  const out=[];
  document.querySelectorAll('button, a[href], [role=button], input[type=search]').forEach(el=>{
    const r=el.getBoundingClientRect();
    if(!r.width||!r.height) return;
    if(r.width<40||r.height<40){
      const label=(el.getAttribute('aria-label')||el.innerText||el.id||el.className||'').trim().slice(0,26);
      out.push({label,w:Math.round(r.width),h:Math.round(r.height),cls:String(el.className||'').slice(0,24)});
    }
  });
  return out;
})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
for(const vp of [{width:390,height:844,name:'390x844'},{width:360,height:640,name:'360x640'}]){
  await p.setViewport({width:vp.width,height:vp.height,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
  await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
  await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1300);
  await p.evaluate(()=>{const t=document.querySelector('#input');t.value='سؤال للاختبار';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();});
  await sleep(1200);
  const chat=await p.evaluate(SWEEP);
  const views={};
  for(const v of ['menu','chats','settings','about']){
    await p.evaluate(v=>window.__xm.openSheet(v),v); await sleep(250);
    views[v]=await p.evaluate(SWEEP);
    await p.evaluate(()=>window.__xm.closeSheets()); await sleep(150);
  }
  console.log(JSON.stringify({vp:vp.name, chat, views},null,1));
}
await b.close();
})();
