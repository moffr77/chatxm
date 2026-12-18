const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const ANSWER="**ثالثًا: معادلة**\nالمساحة = $\\pi r^2$ والنسبة $\\frac{a}{b}$\n\n- نقطة أولى";
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:${JSON.stringify(ANSWER)}}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.evaluateOnNewDocument(BRIDGE);await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.evaluate(()=>localStorage.clear());await p.reload({waitUntil:'load'});await sleep(1500);
const pill=await p.evaluate(()=>!!document.querySelector('#btn-model'));
await p.evaluate(()=>window.__xm.send('وريني معادلة'));
await sleep(2200);
const info=await p.evaluate(()=>{
  const meta=document.querySelector('.msg-meta');
  return {
    frac:document.querySelectorAll('.frac').length,
    mathText:(document.querySelector('.math')||{}).textContent||'',
    metaText:meta?meta.textContent:'',
    metaSvg:meta?meta.querySelectorAll('svg').length:0,
    sup:document.querySelectorAll('.math sup').length
  };
});
await p.screenshot({path:'/tmp/final/r124-math-dark.png'});
await p.evaluate(()=>document.querySelector('#btn-menu').click());
await sleep(500);
const dark=await p.evaluate(()=>{const s=document.querySelector('.sheet');const cs=getComputedStyle(s);return {bg:cs.backgroundColor,bf:cs.backdropFilter};});
await p.screenshot({path:'/tmp/final/r124-menu-dark.png'});
await p.evaluate(()=>document.querySelector('.menu-item[data-act="theme"]').click());
await sleep(600);
await p.screenshot({path:'/tmp/final/r124-menu-light.png'});
const light=await p.evaluate(()=>{const s=document.querySelector('.sheet');const cs=getComputedStyle(s);const root=getComputedStyle(document.documentElement);return {bg:cs.backgroundColor,text:root.getPropertyValue('--text').trim(),text2:root.getPropertyValue('--text-2').trim(),gold:root.getPropertyValue('--gold').trim()};});
await p.evaluate(()=>{const c=document.querySelector('[data-close-sheet]');if(c)c.click();});
await sleep(400);
await p.screenshot({path:'/tmp/final/r124-chat-light.png'});
console.log(JSON.stringify({pillGone:!pill, ...info, dark, light, errs},null,1));
await b.close();
})();
