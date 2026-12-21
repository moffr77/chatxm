const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const QS=process.env.QS?JSON.parse(process.env.QS):[
 'ازاي أقول لصاحبي إنه اتأخر عليا من غير ما يزعل؟',
 'اكتبلي دالة بايثون بترجع أكبر رقم في لستة',
 'سعر الدولار النهاردة'
];
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1300);
const out=[];
for(const q of QS){
  const t0=Date.now();
  await p.evaluate(q=>{const t=document.querySelector('#input');t.value=q;t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();},q);
  let first=null,last=0;
  for(let i=0;i<400;i++){
    const st=await p.evaluate(()=>{
      const bs=[...document.querySelectorAll('.msg.ai .bubble')];
      const cur=bs.length?(bs[bs.length-1].innerText||'').length:0;
      return {cur, busy:!!document.querySelector('#btn-send.stop')};
    });
    if(st.cur&&first===null) first=Date.now()-t0;
    last=st.cur;
    if(!st.busy&&st.cur) break;
    await sleep(120);
  }
  const res=await p.evaluate(()=>{
    const c=JSON.parse(localStorage.getItem('xm.chats'))[0];
    const m=c.msgs[c.msgs.length-1];
    const txt=m.c||'';
    return {
      len:txt.length, txt,
      arabicIndic:(txt.match(/[\u0660-\u0669]/g)||[]).length,
      latinDigits:(txt.match(/[0-9]/g)||[]).length,
      englishWords:(txt.match(/\b[a-zA-Z]{4,}\b/g)||[]).slice(0,6),
      aiSelfTalk:/(كمساعد|as an AI|نموذج لغوي|OpenAI|GPT|Gemini|Groq|Mistral|Claude)/i.test(txt),
      err:!!m.err,
      mdFence:(txt.match(/```/g)||[]).length
    };
  });
  out.push({q, firstPaintMs:first, totalMs:Date.now()-t0, ...res, txt:res.txt.slice(0,220)});
  await sleep(600);
}
console.log(JSON.stringify({out,errs},null,1));
await b.close();
})();
