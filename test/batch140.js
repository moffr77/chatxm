const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.__saved=null;window.__copied=null;window.__shared=null;window.ChatXmNative={platform:()=>'android',copy:(t)=>{window.__copied=t;},share:(t)=>{window.__shared=t;},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:(n,t)=>{window.__saved={kind:'txt',name:n,text:t};window.__savedFile&&window.__savedFile({ok:true,path:'التنزيلات/ChatXm/'+n});},savePdf:(n,t)=>{window.__saved={kind:'pdf',name:n,text:t};window.__savedFile&&window.__savedFile({ok:true,path:'التنزيلات/ChatXm/'+n+'.pdf'});},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,140)));
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(800);
await p.evaluate(()=>{
  localStorage.clear();
  localStorage.setItem('xm.chats', JSON.stringify([
    {id:'c1',title:'محادثة الدولار',ts:Date.now(),msgs:[
      {r:'user',c:'سعر الدولار النهاردة كام؟'},
      {r:'ai',c:'الدولار استقر عند 54.22 جنيه في البنك المركزي.'},
      {r:'user',c:'تمام شكرًا'},
      {r:'ai',c:'العفو، أي وقت.'}
    ]},
    {id:'c2',title:'محادثة السفر',ts:Date.now()-1000,msgs:[
      {r:'user',c:'عايز أروح أسوان'},
      {r:'ai',c:'أحسن وقت للسفر لأسوان في الشتا، والقطار بياخد 12 ساعة.'}
    ]}
  ]));
});
await p.reload({waitUntil:'load'}); await sleep(1500);
const R={};

// ---- 1) export txt / pdf / share
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(300);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="export"]').click()); await sleep(400);
R.exportSheetOpen = await p.evaluate(()=>{const v=document.querySelector('.sheet-view[data-view="export"]'); return !!(v&&v.classList.contains('on'));});
await p.evaluate(()=>document.querySelector('#exp-txt').click()); await sleep(400);
R.txt = await p.evaluate(()=>{const s=window.__saved||{}; return {kind:s.kind, name:s.name, lines:(s.text||'').split('\n').length, hasMsg:(s.text||'').includes('54.22'), hasTitle:(s.text||'').includes('محادثة الدولار')};});
await p.evaluate(()=>document.querySelector('#exp-pdf').click()); await sleep(400);
R.pdf = await p.evaluate(()=>{const s=window.__saved||{}; return {kind:s.kind, name:s.name, len:(s.text||'').length};});
R.pdfNote = await p.evaluate(()=>document.querySelector('#exp-note').textContent);
await p.evaluate(()=>document.querySelector('#exp-share').click()); await sleep(300);
R.share = await p.evaluate(()=>({len:(window.__shared||'').length, hasMsg:(window.__shared||'').includes('54.22')}));
await p.evaluate(()=>{document.querySelector('.sheet-view[data-view="export"] .sheet-back').click();}); await sleep(300);
await p.evaluate(()=>{document.querySelector('#sheet-mask').click();}); await sleep(300);

// ---- 2) pin a message
await p.evaluate(()=>{
  const btns=[...document.querySelectorAll('.msg .mini[data-act="more"]')];
  btns[0].click();
}); await sleep(400);
R.sheetItems = await p.evaluate(()=>[...document.querySelectorAll('.sheet-view[data-view="dyn"] .menu-item')].map(x=>x.textContent.trim()));
await p.evaluate(()=>{const it=[...document.querySelectorAll('.sheet-view[data-view="dyn"] .menu-item')].find(x=>x.textContent.includes('ثبّت')); it&&it.click();}); await sleep(500);
R.pin = await p.evaluate(()=>({bar:!document.getElementById('pin-bar').hidden, chips:[...document.querySelectorAll('.pin-chip')].map(c=>c.textContent)}));
await p.evaluate(()=>{const c=document.querySelector('.pin-chip'); c&&c.click();}); await sleep(600);
R.pinJump = await p.evaluate(()=>!!document.querySelector('.msg.flash'));
await p.evaluate(()=>{document.querySelector('#sheet-mask').classList.remove('on');}); await sleep(200);

// ---- 3) search across all chats
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(300);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="find"]').click()); await sleep(300);
await p.evaluate(()=>{const i=document.getElementById('find-input'); i.value='أسوان'; i.dispatchEvent(new Event('input',{bubbles:true}));}); await sleep(400);
R.findChatMode = await p.evaluate(()=>({count:document.getElementById('find-count').textContent, results:document.querySelectorAll('.fr-item').length}));
await p.evaluate(()=>document.getElementById('find-scope').click()); await sleep(500);
R.findAllMode = await p.evaluate(()=>({count:document.getElementById('find-count').textContent, results:document.querySelectorAll('.fr-item').length, first:(document.querySelector('.fr-item')||{}).textContent, scopeLabel:document.getElementById('find-scope').textContent}));
await p.evaluate(()=>{const r=document.querySelector('.fr-item'); r&&r.click();}); await sleep(900);
R.jumpToOtherChat = await p.evaluate(()=>({chatTitle:(document.querySelector('.pin-chip')?'':'') , flash:!!document.querySelector('.msg.flash'), msgs:document.querySelectorAll('#msgs .msg').length}));

// ---- 4) bubble size + theme auto
await p.evaluate(()=>document.querySelector('#btn-menu').click()); await sleep(250);
await p.evaluate(()=>document.querySelector('.menu-item[data-act="settings"]').click()); await sleep(400);
await p.evaluate(()=>{const b=document.querySelector('#bubble-size .seg-b[data-bub="l"]'); b&&b.click();}); await sleep(300);
R.bub = await p.evaluate(()=>({attr:document.documentElement.getAttribute('data-bub'), pad:getComputedStyle(document.querySelector('.msg .bubble')).padding, saved:JSON.parse(localStorage.getItem('xm.settings')).bub}));
await p.evaluate(()=>{const b=document.querySelector('#theme-mode .seg-b[data-theme-mode="auto"]'); b&&b.click();}); await sleep(300);
R.autoLight = await p.evaluate(()=>({theme:document.documentElement.getAttribute('data-theme'), saved:JSON.parse(localStorage.getItem('xm.settings')).theme}));
await p.emulateMediaFeatures([{name:'prefers-color-scheme', value:'dark'}]); await sleep(500);
R.autoDark = await p.evaluate(()=>document.documentElement.getAttribute('data-theme'));
await p.evaluate(()=>{document.querySelector('#sheet-mask').classList.remove('on');}); await sleep(200);

// ---- 5) long press copies
await p.evaluate(()=>{const b=document.querySelector('.msg .bubble'); const ev=new MouseEvent('mousedown',{bubbles:true}); b.dispatchEvent(ev);}); await sleep(800);
R.longPress = await p.evaluate(()=>({copied:window.__copied}));
await p.evaluate(()=>{document.querySelector('.msg .bubble').dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));});

// reload persistence
await p.reload({waitUntil:'load'}); await sleep(1400);
R.afterReload = await p.evaluate(()=>({bub:document.documentElement.getAttribute('data-bub'), theme:document.documentElement.getAttribute('data-theme'), pins:document.querySelectorAll('.pin-chip').length, pinBar:!document.getElementById('pin-bar').hidden}));
R.errs=errs;
console.log(JSON.stringify(R,null,1));
await p.screenshot({path:'/downloads/batch140.png'});
await b.close();
})();
