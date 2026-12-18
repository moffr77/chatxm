/* fails if any Arabic-Indic digit is rendered anywhere in the app */
const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'الرد فيه أرقام ١٢٣ و٤٥٦٧ عربي-هندي، و1,234 لاتيني.'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
const BAD=/[\u0660-\u0669]/;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(1200);
const many=[]; for(let i=0;i<40;i++) many.push({r:i%2?'ai':'user',c:(i%2?'رد ':'سؤال ')+i+' '+'كلمة '.repeat(10),t:Date.now()-90000+i*1000});
await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'أرقام',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(many)}}]));localStorage.setItem('xm.cur','c1');`);
await p.reload({waitUntil:'load'}); await sleep(1400);
const fails=[]; const seen=[];
const check=async(label)=>{
  const t=await p.evaluate(()=>document.body.innerText);
  seen.push(label+':'+t.length);
  if(BAD.test(t)) fails.push(label+' :: '+t.split('\n').filter(l=>BAD.test(l)).slice(0,3).join(' | '));
};
await check('chat');
await p.evaluate(()=>{const t=document.querySelector('#input'); t.value='اختبار الأرقام'; t.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
await sleep(2500);
const reply=await p.evaluate(()=>{const bs=[...document.querySelectorAll('.msg.ai .bubble')]; return bs.length?bs[bs.length-1].innerText:'';});
await check('chat+reply');
const norm = /123/.test(reply) && /4567/.test(reply) && !BAD.test(reply);
// every sheet view, opened through the app's own router
for(const v of ['menu','chats','files','memory','saved','settings','about']){
  const opened=await p.evaluate((v)=>{ try{ window.__xm.openSheet(v); return true; }catch(e){ return false; } }, v);
  await sleep(700); await check('view:'+v+(opened?'':' FAILED'));
  await p.evaluate(()=>{ try{ window.__xm.closeSheets(); }catch(e){} }); await sleep(400);
}
// model sheet + image sheet
await p.evaluate(()=>{const s=document.querySelector('#sheet-mask'); if(s) s.classList.remove('on'); const b=document.querySelector('#sheet'); if(b) b.hidden=true;});
await sleep(300);
await p.evaluate(()=>document.querySelector('#btn-img').click()); await sleep(600); await check('sheet:image');
await p.evaluate(()=>{const c=document.querySelector('#dyn-sheet .sheet-back'); if(c) c.click();}); await sleep(400);
console.log(JSON.stringify({fails, norm, replySnippet:reply.slice(0,40), seen}));
await b.close();
process.exit(fails.length||!norm?1:0);
})();
