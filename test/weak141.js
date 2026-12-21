const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.__sharedImg=null;window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},savePdf:()=>{},saveImage:()=>{},shareImage:(d,n)=>{window.__sharedImg=d;},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE);
await p.setRequestInterception(true);
let chatHits=0, failFirst=true, delayMs=1200;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'};
p.on('request', async (req)=>{
  const u=req.url();
  if(req.method()==='OPTIONS'){ return req.respond({status:204, headers:CORS, body:''}); }
  if(u.includes('/v1/chat/completions')){
    chatHits++;
    if(failFirst && chatHits===1){ return req.abort('failed'); }
    await sleep(delayMs);
    const body='data: {"choices":[{"delta":{"content":"الدولار"}}]}\n\ndata: {"choices":[{"delta":{"content":" 54.22 جنيه"}}]}\n\ndata: [DONE]\n\n';
    return req.respond({status:200, headers:Object.assign({'Content-Type':'text/event-stream'},CORS), body});
  }
  if(u.includes('/health')) return req.respond({status:200, headers:Object.assign({'Content-Type':'application/json'},CORS), body:'{"ok":true}'});
  return req.continue();
});
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(600);
await p.evaluate(()=>{localStorage.clear();localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة الدولار',ts:Date.now(),msgs:[{r:'user',c:'سعر الدولار النهاردة كام؟'},{r:'ai',c:'الدولار استقر عند 54.22 جنيه في البنك المركزي النهاردة، وده سعر البيع والشراء الرسمي.'},{r:'user',c:'واليورو؟'},{r:'ai',c:'اليورو حوالي 58 جنيه.'}]}]));});
await p.reload({waitUntil:'load'}); await sleep(1400);
// save the chat image for a visual check
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(200);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="export"]').click()); await sleep(300);
await p.evaluate(()=>document.querySelector('#exp-img').click()); await sleep(800);
const durl = await p.evaluate(()=>window.__sharedImg);
if(durl){ fs.writeFileSync('/downloads/chat-shot.jpg', Buffer.from(String(durl).split(',')[1],'base64')); }
const R={imgBytes: durl?Math.round(durl.length*0.75):0};
await p.evaluate(()=>{document.querySelector('.sheet-view[data-view="export"] .sheet-back').click();}); await sleep(200);
await p.evaluate(()=>{document.querySelector('#sheet-mask').classList.remove('on');}); await sleep(200);

// weak network: first POST aborted, then 1.2s delay
const t0=Date.now();
await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='سعر الدولار النهاردة'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
let firstPaint=0, full=0;
for(let k=0;k<60;k++){
  const st=await p.evaluate(()=>{const ms=document.querySelectorAll('.msg.ai'); const last=ms[ms.length-1]; return last?{txt:last.textContent.trim().slice(0,40), busy:document.body.classList.contains('busy')||!!document.querySelector('#btn-send.stop')}:null;});
  if(st && st.txt && st.txt.includes('الدولار') && !firstPaint) firstPaint=Date.now()-t0;
  if(st && st.txt && st.txt.includes('54.22') && !full){ full=Date.now()-t0; break; }
  await sleep(100);
}
R.chatHits=chatHits; R.firstPaintMs=firstPaint; R.fullMs=full;
R.finalText = await p.evaluate(()=>{const ms=document.querySelectorAll('.msg.ai'); const last=ms[ms.length-1]; return last?last.textContent.trim():null;});
R.errs=errs;
console.log(JSON.stringify(R,null,1));
await b.close();
})();
