const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const S='/tmp/final';
const BRIDGE=`window.__calls=[];window.ChatXmNative={platform:()=>'android',copy:t=>window.__calls.push(['copy']),share:t=>window.__calls.push(['share']),speak:()=>window.__calls.push(['speak']),speakQueued:()=>{},stopSpeak:()=>window.__calls.push(['stopSpeak']),setRate:()=>{},ttsStatus:()=>'ar',listen:()=>window.__calls.push(['listen']),saveFile:()=>{window.__calls.push(['saveFile']);window.__savedFile&&window.__savedFile({ok:true,path:'/storage/emulated/0/Download/x.txt'});},saveImage:()=>{window.__calls.push(['saveImage']);window.__savedImage&&window.__savedImage({ok:true,path:'/storage/emulated/0/Download/x.jpg'});},shareImage:()=>window.__calls.push(['shareImage']),openTtsSettings:()=>window.__calls.push(['openTts']),openVoiceSettings:()=>window.__calls.push(['openVoice'])};`;
const ANS="أهلاً! دي إجابة فيها حاجات كتير.\n\n**أولًا**\n- نقطة\n\n| أ | ب |\n| --- | --- |\n| ١ | ٢ |\n\n```js\nconsole.log(1)\n```";
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:${JSON.stringify(ANS)}}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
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
const SIG=`(()=>{const t=document.querySelector('#toast');const sv=document.querySelector('.sheet-view.on');return [document.body.innerText.length,document.documentElement.getAttribute('data-theme')||'',(localStorage.getItem('xm.chats')||'').length,(localStorage.getItem('xm.settings')||'').length,sv?sv.getAttribute('data-view'):'-',document.querySelector('#sheet-mask').classList.contains('on')?'open':'closed',t?t.textContent.slice(0,40):'',document.querySelectorAll('#msgs .msg').length,document.querySelectorAll('.mini').length,document.querySelector('#input').value.length,(document.activeElement&&document.activeElement.id)||''].join('|');})()`;
async function probe(p,label,sel){
  const out=[];
  const n=await p.evaluate(s=>document.querySelectorAll(s).length,sel);
  for(let i=0;i<n;i++){
    const info=await p.evaluate((s,i)=>{const el=document.querySelectorAll(s)[i];if(!el)return null;const r=el.getBoundingClientRect();
      return {txt:(el.innerText||el.getAttribute('aria-label')||'').trim().replace(/\s+/g,' ').slice(0,36),id:el.id||'',vis:r.width>0&&r.height>0,
      sig:(()=>{const t=document.querySelector('#toast');const sv=document.querySelector('.sheet-view.on');return [document.body.innerText.length,document.documentElement.getAttribute('data-theme')||'',(localStorage.getItem('xm.chats')||'').length,(localStorage.getItem('xm.settings')||'').length,sv?sv.getAttribute('data-view'):'-',document.querySelector('#sheet-mask').classList.contains('on')?'open':'closed',t?t.textContent.slice(0,40):'',document.querySelectorAll('#msgs .msg').length,document.querySelectorAll('.mini').length,document.querySelector('#input').value.length,(document.activeElement&&document.activeElement.id)||''].join('|');})()};},sel,i);
    if(!info||!info.vis) continue;
    let err=null;
    try{await p.evaluate((s,i)=>document.querySelectorAll(s)[i].click(),sel,i);}catch(e){err=String(e).slice(0,80);}
    await sleep(430);
    const after=await p.evaluate(`(${SIG})`);
    const calls=await p.evaluate(()=>window.__calls.length);
    if((info.sig===after&&!err)||err) out.push({state:label,txt:info.txt,id:info.id,flag:err?('err:'+err):'no-change',calls});
    await p.evaluate(()=>{const m=document.querySelector('#sheet-mask');if(m&&m.classList.contains('on')){const c=document.querySelector('[data-close-sheet]');if(c)c.click();}});
    await sleep(90);
  }
  return out;
}
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security','--lang=ar-EG']});
const flags=[];
// msg-more expanded
{
  const p=await mk(b,{setup:`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة',ts:Date.now(),model:'xm-smart',msgs:[{r:'user',c:'سؤال',t:Date.now()},{r:'ai',c:${JSON.stringify(ANS)},t:Date.now(),tFirst:900}]}]));localStorage.setItem('xm.cur','c1');`});
  await p.evaluate(()=>{const m=[...document.querySelectorAll('#msgs .mini')].find(x=>/المزيد/.test(x.innerText));if(m)m.click();});
  await sleep(500);
  flags.push(...await probe(p,'msg-more','#msgs .mini, .more-menu button'));
  await p.close();
}
// image msg tools
{
  const p=await mk(b,{setup:`localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة',ts:Date.now(),model:'xm-smart',msgs:[{r:'user',c:'اعمل صورة',t:Date.now()},{r:'ai',img:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',c:'صورة',prompt:'قطة',t:Date.now()}]}]));localStorage.setItem('xm.cur','c1');`});
  flags.push(...await probe(p,'img-msg','#msgs .mini'));
  await p.close();
}
// preview + composer
{
  const p=await mk(b);
  const inp=await p.$('#img-input'); await inp.uploadFile('/tmp/chatxm/assets/www/img/logo.png'); await sleep(2200);
  flags.push(...await probe(p,'preview','#preview button'));
  flags.push(...await probe(p,'composer','.composer button, .pill-main, .abtn'));
  await p.close();
}
// menu sheet
{
  const p=await mk(b);
  await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(400);
  flags.push(...await probe(p,'menu','.sheet-view.on button'));
  await p.close();
}
// sizes
const sizes=[[360,640],[800,360],[1366,768],[412,915]];
for(const [w,h] of sizes){
  for(const theme of ['dark','light']){
    const p=await mk(b,{vp:{width:w,height:h,deviceScaleFactor:1,isMobile:w<600,hasTouch:w<600},
      setup:`localStorage.setItem('xm.settings',JSON.stringify({server:'',name:'محمد',instr:'',tts:true,egy:true,model:'xm-smart',theme:'${theme}',ttsRate:1}));localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة',ts:Date.now(),model:'xm-smart',msgs:[{r:'user',c:'سؤال طويل شوية عن حاجة مهمة جدا',t:Date.now()},{r:'ai',c:${JSON.stringify(ANS)},t:Date.now(),tFirst:900}]}]));localStorage.setItem('xm.cur','c1');`});
    await sleep(700);
    const m=await p.evaluate(()=>({ovf:document.documentElement.scrollWidth>window.innerWidth+1,
      bad:[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>window.innerWidth+2||r.left<-2);}).map(e=>e.tagName+'.'+String(e.className).slice(0,20)).slice(0,5)}));
    await p.screenshot({path:`${S}/q-${w}x${h}-${theme}.png`});
    if(m.ovf) flags.push({state:`size ${w}x${h} ${theme}`,txt:'overflow',flag:'overflow',els:m.bad});
    await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(350);
    await p.screenshot({path:`${S}/q-${w}x${h}-${theme}-menu.png`});
    await p.close();
  }
}
console.log(JSON.stringify({flags},null,1));
await b.close();
})();
