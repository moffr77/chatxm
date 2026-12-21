const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`(function(){var of=window.fetch;window.fetch=function(u,o){var s=String(u);if(s.indexOf('/v1/chat/completions')<0)return of(u,o);
 return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'رد قصير للاختبار عشان نشوف الشكل'}}]}),{status:200,headers:{'content-type':'application/json'}}));};})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
for(const vp of [{w:390,h:844,n:'390'},{w:360,h:640,n:'360'}]){
  const p=await b.newPage();
  await p.setViewport({width:vp.w,height:vp.h,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
  await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
  await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1300);
  await p.evaluate(()=>{const t=document.querySelector('#input');t.value='سؤال للاختبار';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();});
  await sleep(1500);
  const m=await p.evaluate(()=>{
    const c=document.querySelector('.composer'); const r=c.getBoundingClientRect();
    const inp=document.getElementById('input').getBoundingClientRect();
    return {composerH:Math.round(r.height), inputW:Math.round(inp.width), overflow:document.documentElement.scrollWidth>window.innerWidth};
  });
  console.log(vp.n, JSON.stringify(m));
  await p.screenshot({path:'/downloads/composer-'+vp.n+'.png'});
  await p.close();
}
await b.close();
})();
