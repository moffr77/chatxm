const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const ANSWER="**ثالثًا: معادلة**\nالمساحة = $\\pi r^2$\n\n- نقطة أولى";
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:${JSON.stringify(ANSWER)}}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.evaluate(()=>localStorage.clear());await p.reload({waitUntil:'load'});await sleep(1200);
await p.evaluate(()=>{document.documentElement.setAttribute('data-theme','light');});
await sleep(300);
await p.evaluate(()=>window.__xm.send('وريني معادلة'));
await sleep(2000);
const out=await p.evaluate(()=>{
  const g=(sel,prop)=>{const e=document.querySelector(sel);if(!e)return 'none';return getComputedStyle(e)[prop];};
  return {
    theme:document.documentElement.getAttribute('data-theme'),
    accent:getComputedStyle(document.documentElement).getPropertyValue('--accent'),
    mini:g('.msg-tools .mini','color'),
    miniBorder:g('.msg-tools .mini','borderColor'),
    chip:g('.pill-btn','color'),
    composer:g('.composer','backgroundColor'),
    composerBorder:g('.composer','borderColor'),
    bubble:g('.msg.ai .bubble','backgroundColor'),
    bubbleBorder:g('.msg.ai .bubble','borderColor'),
    me:g('.msg.me .bubble','backgroundColor'),
    header:g('.chat-header','backgroundColor'),
    body:g('body','backgroundColor')
  };
});
console.log(JSON.stringify(out,null,1));
await p.screenshot({path:'/tmp/final/r124-light-probe.png'});
await b.close();
})();
