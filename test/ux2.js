const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1300);
const out={};
// 1) draft kept when switching chats
out.draft=await p.evaluate(()=>{
  const inp=document.getElementById('input');
  inp.value='مسودة مش مكتملة'; inp.dispatchEvent(new Event('input',{bubbles:true}));
  const before=inp.value;
  const st=window.__xm.state();
  return {before, chats:st.chats.length};
});
await p.evaluate(()=>{ window.__xm.openChat('other-nonexistent'); });
await sleep(400);
out.draftAfterSwitch=await p.evaluate(()=>({val:document.getElementById('input').value}));
// 2) tools row height + messages per screen
out.density=await p.evaluate(()=>{
  const ai=document.querySelector('.msg.ai');
  const tools=ai&&ai.querySelector('.msg-tools');
  const r=tools?tools.getBoundingClientRect():null;
  return {toolsH:r?Math.round(r.height):null, toolsGap:tools?getComputedStyle(tools).marginTop:null};
});
// 3) jump-to-bottom button position vs composer
out.jump=await p.evaluate(()=>{
  const b=document.getElementById('to-bottom');
  if(!b) return 'missing';
  const r=b.getBoundingClientRect(); const c=document.querySelector('.composer').getBoundingClientRect();
  return {btnBottom:Math.round(r.bottom), composerTop:Math.round(c.top), overlap:r.bottom>c.top};
});
// 4) empty-state hero on first open, and after messages
out.hero=await p.evaluate(()=>({hidden:!!document.querySelector('#chat-empty.hide'), exists:!!document.querySelector('#chat-empty')}));
// 5) toast overlap with composer
out.toast=await p.evaluate(()=>{
  const t=document.getElementById('toast'); if(!t) return 'missing';
  t.classList.add('on'); const r=t.getBoundingClientRect(); const c=document.querySelector('.composer').getBoundingClientRect();
  const o={toastBottom:Math.round(r.bottom), composerTop:Math.round(c.top), overlap:r.bottom>c.top};
  t.classList.remove('on'); return o;
});
// 6) font size of message text and line-height (readability)
out.type=await p.evaluate(()=>{
  const bub=document.querySelector('.msg.ai .bubble'); if(!bub) return null;
  const cs=getComputedStyle(bub);
  return {fontSize:cs.fontSize, lineHeight:cs.lineHeight, maxWidth:cs.maxWidth};
});
console.log(JSON.stringify(out,null,1));
await b.close();
})();
