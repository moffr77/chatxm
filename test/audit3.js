const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const BRIDGE=`window.__calls=[];window.ChatXmNative={platform:()=>'android',copy:t=>window.__calls.push(['copy']),share:t=>window.__calls.push(['share']),speak:()=>window.__calls.push(['speak']),speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>window.__calls.push(['listen']),saveFile:()=>{window.__calls.push(['saveFile']);window.__savedFile&&window.__savedFile({ok:true,path:'/storage/emulated/0/Download/x.txt'});},saveImage:()=>{window.__calls.push(['saveImage']);window.__savedImage&&window.__savedImage({ok:true,path:'/storage/emulated/0/Download/x.jpg'});},shareImage:()=>window.__calls.push(['shareImage']),openTtsSettings:()=>window.__calls.push(['openTts']),openVoiceSettings:()=>window.__calls.push(['openVoice'])};`;
const ANS="أهلاً يا محمد! دي إجابة.\n\n**عنوان**\n- نقطة أولى\n- نقطة تانية";
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:${JSON.stringify(ANS)}}}]}),{status:200,headers:{'content-type':'application/json'}}));if(s.includes('pollinations'))return Promise.reject(new TypeError('Failed to fetch'));return of(u,o);};`;
async function mk(b,opts={}){
  const p=await b.newPage();
  await p.setViewport(opts.vp||{width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
  await p.evaluateOnNewDocument(BRIDGE);
  await p.evaluateOnNewDocument(MOCK);
  if(opts.setup) await p.evaluateOnNewDocument(opts.setup);
  await p.goto(URL,{waitUntil:'load'});
  await p.evaluate(()=>localStorage.clear());
  await p.reload({waitUntil:'load'});
  await sleep(1500);
  p.__errs=errs;return p;
}
const SIG=`(()=>{const t=document.querySelector('#toast');const sv=document.querySelector('.sheet-view.on');return [document.body.innerText.length,document.documentElement.getAttribute('data-theme')||'',(localStorage.getItem('xm.chats')||'').length,(localStorage.getItem('xm.settings')||'').length,sv?sv.getAttribute('data-view'):'-',document.querySelector('#sheet-mask').classList.contains('on')?'open':'closed',t?t.textContent.slice(0,40):'',document.querySelectorAll('#msgs .msg').length,(document.activeElement&&document.activeElement.id)||''].join('|');})()`;
async function clickAll(p,label,sel){
  const out=[];
  const n=await p.evaluate(s=>document.querySelectorAll(s).length,sel);
  for(let i=0;i<n;i++){
    const info=await p.evaluate((s,i)=>{const el=document.querySelectorAll(s)[i];if(!el)return null;
      const r=el.getBoundingClientRect();
      return {txt:(el.innerText||el.getAttribute('aria-label')||'').trim().replace(/\s+/g,' ').slice(0,34),id:el.id||'',cls:el.className.toString().slice(0,30),vis:r.width>0&&r.height>0,
        sig:(()=>{const t=document.querySelector('#toast');const sv=document.querySelector('.sheet-view.on');return [document.body.innerText.length,document.documentElement.getAttribute('data-theme')||'',(localStorage.getItem('xm.chats')||'').length,(localStorage.getItem('xm.settings')||'').length,sv?sv.getAttribute('data-view'):'-',document.querySelector('#sheet-mask').classList.contains('on')?'open':'closed',t?t.textContent.slice(0,40):'',document.querySelectorAll('#msgs .msg').length,(document.activeElement&&document.activeElement.id)||''].join('|');})()};},sel,i);
    if(!info||!info.vis) continue;
    const before=info.sig;
    let err=null;
    try{ await p.evaluate((s,i)=>{const el=document.querySelectorAll(s)[i];el.click();},sel,i); }catch(e){err=String(e).slice(0,80);}
    await sleep(420);
    const after=await p.evaluate(`(${SIG})`);
    const calls=await p.evaluate(()=>window.__calls.length);
    if(before===after && !err) out.push({state:label,txt:info.txt,id:info.id,flag:'no-change',calls});
    if(err) out.push({state:label,txt:info.txt,id:info.id,flag:'err:'+err});
    // reset to a sane state between clicks
    await p.evaluate(()=>{const m=document.querySelector('#sheet-mask');if(m&&m.classList.contains('on')){const c=document.querySelector('[data-close-sheet]');if(c)c.click();}});
    await sleep(120);
  }
  return out;
}
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security','--lang=ar-EG']});
const flags=[];
// A: empty state
{
  const p=await mk(b);
  flags.push(...await clickAll(p,'empty','#chat-empty button, #chat-empty .ce-chip, .chat-header button, .composer button'));
  await p.close();
}
// B: chat with messages
{
  const p=await mk(b,{setup:`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة',ts:Date.now(),model:'xm-smart',msgs:[{r:'user',c:'سؤال',t:Date.now()},{r:'ai',c:${JSON.stringify(ANS)},t:Date.now(),tFirst:1200}]}]));localStorage.setItem('xm.cur','c1');`});
  flags.push(...await clickAll(p,'chat','#msgs .msg-tools button, #msgs .mini, .jump-bar button, #btn-more-msgs'));
  await p.close();
}
// C: sheets
for(const act of ['settings','memory','saved','files','about','chats']){
  const p=await mk(b,{setup:`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة',ts:Date.now(),model:'xm-smart',msgs:[{r:'user',c:'سؤال',t:Date.now()},{r:'ai',c:'رد',t:Date.now()}]}]));localStorage.setItem('xm.cur','c1');localStorage.setItem('xm.facts',JSON.stringify([{k:'اسم',v:'محمد'}]));`});
  await p.evaluate(a=>{document.querySelector('#btn-menu').click();setTimeout(()=>{const el=document.querySelector('.menu-item[data-act="'+a+'"]');if(el)el.click();},260);},act);
  await sleep(800);
  flags.push(...await clickAll(p,'sheet:'+act,'.sheet-view.on button, .sheet-view.on .row-toggle, .sheet-view.on .menu-item'));
  await p.close();
}
console.log(JSON.stringify({flags},null,1));
await b.close();
})();
