const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1200);
const before=await p.evaluate(()=>{ try{ window.__xm.openSheet('settings'); }catch(e){ return 'err '+e.message; } const m=document.querySelector('#sheet-mask'); return m.className; });
await sleep(500);
const mid=await p.evaluate(()=>document.querySelector('#sheet-mask').className);
await p.setViewport({width:800,height:360,deviceScaleFactor:2,isMobile:false,hasTouch:false}); await sleep(800);
const after=await p.evaluate(()=>{const m=document.querySelector('#sheet-mask'); const s=document.querySelector('#sheet'); const v=document.querySelector('.sheet-view[data-view="settings"]'); return {mask:m.className, sheetRect: s?{h:Math.round(s.getBoundingClientRect().height), bottom:Math.round(s.getBoundingClientRect().bottom)}:null, viewVisible: v? !!v.offsetParent : null};});
await p.screenshot({path:'/tmp/final/rotate-landscape.png'});
console.log(JSON.stringify({before, mid, after}));
await b.close();
})();
