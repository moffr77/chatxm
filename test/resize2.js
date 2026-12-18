const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1200);
await p.evaluate(()=>{ window.__xm.openSheet('settings'); window.__log=[]; const m=document.querySelector('#sheet-mask'); m.__marker='x'; window.__sameEl=()=>document.querySelector('#sheet-mask').__marker==='x'; const cs=m.classList; const o=cs.remove.bind(cs); cs.remove=function(){ window.__log.push('remove('+[].join.call(arguments,',')+')'); return o.apply(null,arguments); }; const d=Object.getOwnPropertyDescriptor(Element.prototype,'className'); });
await sleep(400);
const a=await p.evaluate(()=>document.querySelector('#sheet-mask').className);
await p.setViewport({width:800,height:360,deviceScaleFactor:2,isMobile:false,hasTouch:false}); await sleep(900);
const out=await p.evaluate(()=>({cls:document.querySelector('#sheet-mask').className, log:window.__log, sameEl:window.__sameEl(), hidden:document.querySelector('#sheet-mask').hidden, disp:getComputedStyle(document.querySelector('#sheet-mask')).display}));
console.log(JSON.stringify({a, out},null,1));
await b.close();
})();
