const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const URL='file:///tmp/chatxm/assets/www/index.html';
async function run(mode){
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:360,height:640,deviceScaleFactor:1,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument(BRIDGE);
 await p.evaluateOnNewDocument(`
   window.__sent=[];
   const of=window.fetch;
   window.fetch=function(u,o){
     const s=String(u);
     if(s.includes('/v1/chat/completions')){
       try{ window.__sent.push(JSON.parse(o.body)); }catch(e){}
       if('${mode}'==='500') return Promise.resolve(new Response(JSON.stringify({error:{message:'INTERNAL upstream provider gemini failed'}}),{status:500,headers:{'content-type':'application/json'}}));
       if('${mode}'==='429') return Promise.resolve(new Response(JSON.stringify({error:{message:'RATE_LIMIT'}}),{status:429,headers:{'content-type':'application/json'}}));
       if('${mode}'==='net') return Promise.reject(new TypeError('Failed to fetch'));
       if('${mode}'==='en') return Promise.resolve(new Response(JSON.stringify({error:{message:'Something went wrong at the provider'}}),{status:502,headers:{'content-type':'application/json'}}));
       return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'تمام'}}]}),{status:200,headers:{'content-type':'application/json'}}));
     }
     if(s.includes('pollinations')){ window.__sent.push({poll:true}); return Promise.reject(new TypeError('Failed to fetch')); }
     return of(u,o);
   };`);
 await p.goto(URL,{waitUntil:'load'}); await sleep(900);
 const msgs=[]; for(let i=0;i<30;i++) msgs.push({r:i%2?'ai':'user',c:(i%2?'رد ':'سؤال ')+i+' '+'كلمة '.repeat(12),t:Date.now()-60000+i*100});
 await p.evaluate(`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'ت',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(msgs)}}]));localStorage.setItem('xm.cur','c1');`);
 await p.reload({waitUntil:'load'}); await sleep(1300);
 await p.type('#input','اختبار الفشل');
 await p.click('#btn-send');
 await sleep(3500);
 const out=await p.evaluate(()=>({
   lastBubbles:[...document.querySelectorAll('.msg.ai .bubble')].slice(-2).map(b=>b.innerText.trim()),
   toast:(document.querySelector('#toast')||{}).innerText||'',
   sentCount: (window.__sent||[]).length,
   firstSent: (window.__sent||[]).map(s=>s.poll?'pollinations':(s.messages?s.messages.length+' msgs / '+JSON.stringify(s).length+' chars':'?')).slice(0,3)
 }));
 await p.screenshot({path:'/tmp/final/err-'+mode+'.png'});
 console.log(mode, JSON.stringify(out).slice(0,900));
 await b.close();
}
(async()=>{ for(const m of ['500','429','net','en']) await run(m); })();
