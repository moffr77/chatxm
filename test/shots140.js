const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},savePdf:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(700);
await p.evaluate(()=>{localStorage.clear();localStorage.setItem('xm.chats',JSON.stringify([
 {id:'c1',title:'محادثة الدولار',ts:Date.now(),msgs:[
  {r:'user',c:'سعر الدولار النهاردة كام؟'},
  {r:'ai',c:'الدولار استقر عند 54.22 جنيه في البنك المركزي النهاردة.',pin:true},
  {r:'user',c:'واليورو؟'},
  {r:'ai',c:'اليورو حوالي 58 جنيه.'}
 ]},
 {id:'c2',title:'محادثة السفر',ts:Date.now()-1000,msgs:[{r:'user',c:'عايز أروح أسوان'},{r:'ai',c:'القطار لأسوان بياخد 12 ساعة.'}]}
]));});
await p.reload({waitUntil:'load'}); await sleep(1400);
await p.screenshot({path:'/downloads/pin-bar.png'});
// find all chats
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(250);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="find"]').click()); await sleep(300);
await p.evaluate(()=>document.getElementById('find-scope').click()); await sleep(200);
await p.evaluate(()=>{const i=document.getElementById('find-input'); i.value='أسوان'; i.dispatchEvent(new Event('input',{bubbles:true}));}); await sleep(500);
await p.screenshot({path:'/downloads/find-all.png'});
// 360 width check
await p.setViewport({width:360,height:640,deviceScaleFactor:2,isMobile:true,hasTouch:true}); await sleep(500);
await p.screenshot({path:'/downloads/find-all-360.png'});
// export sheet
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true}); await sleep(300);
await p.evaluate(()=>{document.getElementById('find-close').click();}); await sleep(200);
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(250);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="export"]').click()); await sleep(500);
await p.screenshot({path:'/downloads/export-sheet.png'});
// settings rows
await p.evaluate(()=>{document.querySelector('.sheet-view[data-view="export"] .sheet-back').click();}); await sleep(300);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="settings"]').click()); await sleep(500);
await p.evaluate(()=>{const el=document.querySelector('#bubble-size'); el.scrollIntoView({block:'center'});}); await sleep(400);
await p.screenshot({path:'/downloads/settings140.png'});
console.log('shots done');
await b.close();
})();
