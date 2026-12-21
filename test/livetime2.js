const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const TRACE=`(function(){
  window.__t=[]; var of=window.fetch; var t0=performance.now();
  window.fetch=function(u,o){
    var s=String(u); var id=window.__t.length;
    var rec={i:id,url:s.slice(0,60),start:Math.round(performance.now()-t0)};
    window.__t.push(rec);
    return of(u,o).then(function(r){ rec.end=Math.round(performance.now()-t0); rec.status=r.status; return r; },
                       function(e){ rec.err=String(e).slice(0,40); rec.end=Math.round(performance.now()-t0); throw e; });
  };
})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(TRACE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>{localStorage.clear(); localStorage.setItem('xm.settings', JSON.stringify({server: 'https://cc2ad5ad-chatxm-ai.moffr77.workers.dev', theme:'light'}));}); await p.reload({waitUntil:'load'}); await sleep(1300);
const t0=Date.now();
await p.evaluate(()=>{const t=document.querySelector('#input');t.value="سعر الدولار النهاردة";t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();});
let first=null;
for(let i=0;i<400;i++){
  const st=await p.evaluate(()=>{const bs=[...document.querySelectorAll('.msg.ai .bubble')];return {cur:bs.length?(bs[bs.length-1].innerText||'').length:0,busy:!!document.querySelector('#btn-send.stop')};});
  if(st.cur&&first===null) first=Date.now()-t0;
  if(!st.busy&&st.cur) break;
  await sleep(120);
}
await sleep(11000);
const trace=await p.evaluate(()=>window.__t);
const res=await p.evaluate(()=>{
  const c=JSON.parse(localStorage.getItem('xm.chats'))[0];
  const m=c.msgs[c.msgs.length-1];
  const el=document.querySelector('.srcs');
  return {txt:m.c, hasUrl:/https?:\/\//.test(m.c), srcs:(m.srcs||[]).length, srcsDom:el?el.querySelectorAll('a').length:0};
});
console.log(JSON.stringify({firstPaintMs:first,totalMs:Date.now()-t0,trace,res},null,1));
await b.close();
})();
