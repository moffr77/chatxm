const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const S='/tmp/shots';
const BRIDGE=`window.__calls=[];window.ChatXmNative={platform:()=>'android',copy:t=>window.__calls.push(['copy']),share:t=>window.__calls.push(['share']),speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:(d,n)=>window.__calls.push(['saveImage',n]),shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'ملخص تجريبي: الملف اتقرا تمام.'}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
async function mk(b,opts={}){
  const p=await b.newPage();
  await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,200))); p.on('console',m=>{if(m.type()==='error')errs.push('c:'+m.text().slice(0,200));});
  await p.evaluateOnNewDocument(BRIDGE);
  if(opts.setup) await p.evaluateOnNewDocument(opts.setup);
  await p.goto(URL,{waitUntil:'load'});
  await p.evaluate(()=>localStorage.clear());
  await p.reload({waitUntil:'load'});
  await sleep(1700);
  p.__errs=errs; return p;
}
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG','--disable-web-security']});
const R={};
// make a real PDF with chrome
{
  const p=await b.newPage();
  await p.setContent('<html dir="rtl" lang="ar"><body style="font-family:sans-serif;padding:40px"><h1>تقرير تجريبي</h1><p>هذا ملف PDF فيه نص عربي ورقم 2026 للتجربة.</p><p>Sales grew 12% in the last quarter.</p></body></html>');
  await p.pdf({path:'/tmp/files/test.pdf',format:'A4'});
  await p.close();
}
// file extraction
{
  const p=await mk(b,{setup:MOCK});
  for(const f of ['/tmp/files/test.txt','/tmp/files/test.docx','/tmp/files/test.xlsx','/tmp/files/test.pptx','/tmp/files/test.pdf']){
    const inp=await p.$('#file-input');
    await inp.uploadFile(f);
    await sleep(2600);
  }
  R.files=await p.evaluate(()=>window.__xm.state().files.map(f=>({n:f.name,kind:f.kind,chars:f.chars,head:f.text.slice(0,60).replace(/\n/g,' ')})));
  R.fileMsgs=await p.evaluate(()=>[...document.querySelectorAll('#msgs .msg')].map(m=>m.innerText.replace(/\n/g,' | ').slice(0,60)));
  R.errsF=p.__errs;
  await p.screenshot({path:S+'/e01-filesummary.png'});
  await p.close();
}
// image generation end to end (real network)
{
  const p=await mk(b);
  await p.evaluate(()=>window.__xm.send('اعملي صورة لمقهى اسمه نجمة'));
  let got=false;
  for(let i=0;i<75;i++){await sleep(1000);const st=await p.evaluate(()=>({busy:document.querySelector('#btn-send').classList.contains('stop'),img:document.querySelectorAll('#msgs .msg.ai .bubble-img img').length,err:document.querySelectorAll('#msgs .msg.ai.err').length}));if(!st.busy){got=true;R.imgState=st;break;}}
  R.imgDone=got;
  await p.screenshot({path:S+'/e02-image.png'});
  R.errsI=p.__errs;
  await p.close();
}
// more sheet + light theme
{
  const p=await mk(b,{setup:MOCK});
  await p.evaluate(()=>window.__xm.send('قول أهلاً'));
  await sleep(2500);
  await p.evaluate(()=>{const m=document.querySelectorAll('.msg.ai .mini[data-act="more"]');m[m.length-1].click();});
  await sleep(500);
  R.more=await p.evaluate(()=>[...document.querySelectorAll('#dyn-sheet .menu-item')].map(x=>x.textContent.trim()));
  await p.screenshot({path:S+'/e03-more.png'});
  await p.evaluate(()=>window.__xm.closeSheets());
  await sleep(300);
  await p.evaluate(()=>{document.querySelector('#btn-menu').click();});
  await sleep(300);
  await p.evaluate(()=>document.querySelector('.menu-item[data-act="theme"]').click());
  await sleep(200);
  await p.evaluate(()=>window.__xm.closeSheets());
  await sleep(500);
  await p.screenshot({path:S+'/e04-light-chat.png'});
  R.theme=await p.evaluate(()=>document.documentElement.getAttribute('data-theme'));
  R.themeStored=await p.evaluate(()=>JSON.parse(localStorage.getItem('xm.settings')).theme);
  await p.close();
}
console.log(JSON.stringify(R,null,1));
await b.close();
})();
