const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
// cold start without a tap
{
 const p=await b.newPage();
 await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument(BRIDGE);
 const t0=Date.now();
 await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
 const tLoad=Date.now()-t0;
 await p.waitForFunction(()=>{const s=document.querySelector('#scr-chat'); return s && s.classList.contains('active');},{timeout:5000});
 console.log('auto', JSON.stringify({loadMs:tLoad, chatActiveMs:Date.now()-t0}));
 await p.close();
}
// tap to skip
{
 const p=await b.newPage();
 await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument(BRIDGE);
 const t0=Date.now();
 await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(60);
 await p.evaluate(()=>{const s=document.querySelector('#scr-splash'); s.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));});
 await p.waitForFunction(()=>{const s=document.querySelector('#scr-chat'); return s && s.classList.contains('active');},{timeout:3000});
 console.log('tap ', JSON.stringify({chatActiveMs:Date.now()-t0}));
 await p.close();
}
await b.close();
})();
