const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await p.evaluateOnNewDocument(BRIDGE);
const t0=Date.now();
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.waitForFunction(()=>document.querySelector('#scr-chat.active')&&document.querySelector('#input'),{timeout:8000});
const interactive=Date.now()-t0;
await sleep(1500);
const out={interactiveMs:interactive};

// sheets
out.sheets={};
for(const v of ['menu','chats','memory','settings','saved','files','about']){
  const ms=await p.evaluate((v)=>{const t=performance.now(); window.__xm.openSheet(v); const el=document.querySelector('.sheet-view.on'); return Math.round(performance.now()-t);},v);
  out.sheets[v]=ms;
  await p.evaluate(()=>window.__xm.closeSheets());
}
// composer buttons
out.buttons=await p.evaluate(()=>{
  const ids=['btn-send','btn-img','btn-file','btn-mic','btn-menu'];
  const o={};
  ids.forEach(id=>{const e=document.getElementById(id); if(!e){o[id]='missing';return;} const r=e.getBoundingClientRect(); o[id]={w:Math.round(r.width),h:Math.round(r.height),y:Math.round(r.y)};});
  const send=document.getElementById('btn-send');
  o.sendDisabledWhenEmpty=send?send.disabled:null;
  const inp=document.getElementById('input');
  o.inputFont=inp?getComputedStyle(inp).fontSize:null;
  return o;
});
// long chat render
out.bigChat=await p.evaluate(()=>{
  const mk=(n)=>{const msgs=[]; for(let i=0;i<n;i++){ msgs.push({r:'user',c:'سؤال رقم '+i+' عن حاجة مهمة في الحياة'}); msgs.push({r:'ai',c:('رد طويل رقم '+i+'. ').repeat(30)}); } return msgs;};
  const chats=[{id:'big1',title:'محادثة كبيرة',ts:Date.now(),msgs:mk(200)}];
  localStorage.setItem('xm.chats',JSON.stringify(chats));
  return {ok:true};
});
await p.reload({waitUntil:'load'}); await sleep(1600);
out.bigChatRender=await p.evaluate(()=>{
  const t=performance.now(); window.__xm.renderMsgs(); const ms=Math.round(performance.now()-t);
  const nodes=document.querySelectorAll('#msgs *').length;
  const msgs=document.querySelectorAll('.msg').length;
  const stored=JSON.parse(localStorage.getItem('xm.chats'))[0].msgs.length;
  return {renderMs:ms,nodes,domMsgs:msgs,storedMsgs:stored};
});
// scroll cost on a long thread
out.scroll=await p.evaluate(async()=>{
  const box=document.getElementById('msgs');
  box.scrollTop=0;
  const t=performance.now();
  for(let i=0;i<40;i++){ box.scrollTop=i*40; await new Promise(r=>requestAnimationFrame(r)); }
  const ms=Math.round(performance.now()-t);
  return {scrollMs40Frames:ms, scrollHeight:box.scrollHeight, clientHeight:box.clientHeight};
});
// message tool buttons: how many are always visible
out.tools=await p.evaluate(()=>{
  const m=document.querySelector('.msg.ai');
  if(!m) return null;
  const btns=[...m.querySelectorAll('.msg-tools button')].map(b=>({t:b.innerText.trim().slice(0,12),h:Math.round(b.getBoundingClientRect().height)}));
  return {count:btns.length,btns,visible:!!m.querySelector('.msg-tools')&&getComputedStyle(m.querySelector('.msg-tools')).opacity!=='0'};
});
// persistence across reload
await p.evaluate(()=>{localStorage.clear();});
await p.reload({waitUntil:'load'}); await sleep(1400);
await p.evaluate(()=>{const t=document.querySelector('#input');t.value='رسالة اختبار الحفظ';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#btn-send').click();});
await sleep(1200);
out.persist=await p.evaluate(()=>{
  const c=JSON.parse(localStorage.getItem('xm.chats')||'[]');
  return {chats:c.length, msgs:c[0]?c[0].msgs.length:0, last:c[0]&&c[0].msgs.length?String(c[0].msgs[c[0].msgs.length-1].c).slice(0,40):null};
});
out.errs=errs.slice(0,5);
console.log(JSON.stringify(out,null,1));
await b.close();
})();
