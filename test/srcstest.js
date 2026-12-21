const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const DELAY=+(process.env.SDELAY||8000);
const MOCK=`(function(){
  var of=window.fetch;
  window.fetch=function(u,o){
    var s=String(u);
    if(s.indexOf('/v1/search')>=0){
      return new Promise(function(res){ setTimeout(function(){
        res(new Response(JSON.stringify({q:'x',count:3,results:[
          {title:'سعر الدولار يتراجع في البنوك المصرية',url:'https://news.google.com/rss/articles/CBMiX0FVX3lxTE1zWjVQRnpZeDdRUnM5',snippet:'خبر حديث',src:'Google News'},
          {title:'الدولار يسجل 47.8 جنيه',url:'https://www.elaosboa.com/3062543/',snippet:'سجل الدولار 47.80 جنيه للبيع',src:'Bing News'},
          {title:'البنك المركزي يثبت أسعار الفائدة',url:'https://www.elzmannews.com/550412',snippet:'قرار المركزي',src:'Bing News'}
        ]}),{status:200,headers:{'content-type':'application/json'}}));
      }, ${DELAY}); });
    }
    if(s.indexOf('/v1/chat/completions')>=0){
      return new Promise(function(res){ setTimeout(function(){
        res(new Response(JSON.stringify({choices:[{message:{content:'الدولار تراجع النهاردة في البنوك المصرية.\n\nالمصادر:\n- [المصري اليوم](https://www.elaosboa.com/3060467/)\n- [الزمان](https://www.elzmannews.com/550407)\n\n\u0060\u0060\u0060python\nprint(\"https://example.com/a/very/long/url/here\")\n\u0060\u0060\u0060'}}]}),{status:200,headers:{'content-type':'application/json'}}));
      }, 600); });
    }
    return of(u,o);
  };
})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1300);
const t0=Date.now();
await p.evaluate(()=>{const t=document.querySelector('#input');t.value='سعر الدولار النهاردة';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();});
let first=null;
for(let i=0;i<200;i++){
  const st=await p.evaluate(()=>{const bs=[...document.querySelectorAll('.msg.ai .bubble')];return {cur:bs.length?(bs[bs.length-1].innerText||'').length:0,busy:!!document.querySelector('#btn-send.stop')};});
  if(st.cur&&first===null) first=Date.now()-t0;
  if(!st.busy&&st.cur) break;
  await sleep(100);
}
const answerAt=Date.now()-t0;
let srcs=null, srcsAt=null;
for(let i=0;i<200;i++){
  const s=await p.evaluate(()=>{const el=document.querySelector('.srcs'); if(!el) return null; return {n:el.querySelectorAll('a').length, txt:el.innerText.replace(/\n+/g,' | ').slice(0,160)};});
  if(s){ srcs=s; srcsAt=Date.now()-t0; break; }
  await sleep(250);
}
const answer=await p.evaluate(()=>{const c=JSON.parse(localStorage.getItem('xm.chats'))[0]; const m=c.msgs[c.msgs.length-1]; return {txt:m.c, hasUrl:/https?:\/\//.test(m.c), srcs:(m.srcs||[]).length};});
console.log(JSON.stringify({searchDelayMs:DELAY, firstPaintMs:first, answerAtMs:answerAt, srcs, srcsAtMs:srcsAt, answer},null,1));
await b.close();
})();
