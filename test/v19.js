const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots20'; fs.mkdirSync(S,{recursive:true});
const out={};
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
// stub the native bridge so voice/TTS branches are exercised
await p.evaluateOnNewDocument(()=>{
  window.__calls=[];
  window.ChatXmNative={
    ttsStatus:()=> 'no_ar', speak:()=>{window.__calls.push('speak')},
    openTtsSettings:()=>{window.__calls.push('openTts')},
    openVoiceSettings:()=>{window.__calls.push('openVoice')},
    listen:()=>{window.__calls.push('listen')},
    copy:()=>{}, share:()=>{}, shareImage:()=>{window.__calls.push('shareImage')},
    saveImage:()=>{}
  };
});
const t0=Date.now();
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await sleep(120);
await p.screenshot({path:S+'/01-splash.png'});
out.splashVisibleAtMs=Date.now()-t0;
// wait for splash -> chat
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
const tLoad=Date.now();
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:5000});
out.splashToChatMs=Date.now()-tLoad;
await sleep(300);
await p.screenshot({path:S+'/02-empty-dark.png'});

// ---- staged file progress: real File -> extraction -> summarising ----
await p.evaluate(()=>{
  const txt='تقرير المشروع\n\nالهدف: بناء مساعد ذكي عربي مجاني على أندرويد.\nالحالة: واجهة واحدة، صور، صوت، ملفات.\nالخطوة القادمة: اختبار على جهاز حقيقي.\n'.repeat(20);
  const f=new File([txt],'تقرير.txt',{type:'text/plain'});
  window.__xm.addFile(f);
});
await sleep(700);
out.progressMid = await p.evaluate(()=>{const e=document.querySelector('#progress');return {hidden:e.hidden,label:(document.querySelector('#progress-label')||{}).textContent,width:(document.querySelector('#progress-bar')||{}).style.width,indet:e.classList.contains('indet')};});
await p.screenshot({path:S+'/03-file-progress.png'});
for(let i=0;i<200;i++){await sleep(300); if(await p.evaluate(()=>!document.querySelector('#btn-send').disabled)) break;}
await sleep(500);
out.fileAnswer = await p.evaluate(()=>{const bs=document.querySelectorAll('.msg.ai .bubble');return bs.length?bs[bs.length-1].innerText.slice(0,200):'';});
out.progressAfter = await p.evaluate(()=>document.querySelector('#progress').hidden);
await p.screenshot({path:S+'/04-file-answer.png'});

// ---- image bubble tools row (share button) ----
const svg="data:image/svg+xml;utf8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a1052"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="600" height="600" fill="url(#g)"/><circle cx="300" cy="240" r="110" fill="#c4b5fd" opacity=".9"/><text x="300" y="480" font-size="52" fill="#fff" text-anchor="middle" font-family="sans-serif">CHAT XM</text></svg>');
await p.evaluate((img)=>{ window.__xm.send(' ', img, 'اعملي صورة'); }, svg);
await sleep(1500);
out.imgTools = await p.evaluate(()=>[...document.querySelectorAll('.msg.ai .msg-tools .mini')].map(b=>b.textContent));
await p.screenshot({path:S+'/05-image-tools-dark.png'});
await p.evaluate(()=>{document.documentElement.setAttribute('data-theme','light'); window.__xm.setSettings({theme:'light'});});
await sleep(400); await p.screenshot({path:S+'/06-image-tools-light.png'});
await p.evaluate(()=>{document.documentElement.setAttribute('data-theme','dark'); window.__xm.setSettings({theme:'dark'});});

// click share -> native bridge
out.shareClick = await p.evaluate(()=>{const btns=[...document.querySelectorAll('.msg.ai .msg-tools .mini')];const s=btns.find(b=>b.textContent.includes('شارك'));if(!s)return 'no-button';s.click();return window.__calls.join(',');});
await sleep(300); await p.screenshot({path:S+'/07-share-toast.png'});

// ---- TTS missing arabic voice ----
out.ttsToast = await p.evaluate(()=>{
  window.__xm.speak('أهلا بيك في شات إكس إم');
  const t=document.querySelector('#toast');
  return {on:t.classList.contains('on'),act:t.classList.contains('act'),text:t.innerText};
});
await sleep(200); await p.screenshot({path:S+'/08-tts-toast-dark.png'});
out.ttsClick = await p.evaluate(()=>{const b=document.querySelector('#toast .t-act'); if(!b) return 'no-btn'; b.click(); return window.__calls.join(',');});
await p.evaluate(()=>{document.documentElement.setAttribute('data-theme','light'); window.__xm.setSettings({theme:'light'});});
await sleep(300);
out.ttsToastLight = await p.evaluate(()=>{window.__xm.speak('مرحبا'); const t=document.querySelector('#toast'); return t.innerText;});
await sleep(200); await p.screenshot({path:S+'/09-tts-toast-light.png'});
await p.evaluate(()=>{document.documentElement.setAttribute('data-theme','dark'); window.__xm.setSettings({theme:'dark'});});

// ---- recognizer missing ----
out.voiceToast = await p.evaluate(()=>{ window.__voice({type:'error',code:'no_recognizer'}); const t=document.querySelector('#toast'); return {text:t.innerText,act:t.classList.contains('act')}; });
await sleep(200); await p.screenshot({path:S+'/10-voice-toast.png'});
out.voiceClick = await p.evaluate(()=>{const b=document.querySelector('#toast .t-act'); if(!b) return 'no-btn'; b.click(); return window.__calls.join(',');});

// ---- english/raw error must never surface ----
await p.evaluate(()=>{
  window.fetch=()=>Promise.resolve(new Response('{"error":{"message":"Internal Server Error: upstream connect timeout"}}',{status:500,headers:{'content-type':'application/json'}}));
});
await p.evaluate(()=>{window.__xm.send('اسأل سؤال بسيط');});
await sleep(2500);
out.errText = await p.evaluate(()=>{const bs=document.querySelectorAll('.msg.ai .bubble');return bs.length?bs[bs.length-1].innerText:'';});
await p.screenshot({path:S+'/11-error-arabic.png'});

// ---- english scan over visible text ----
out.english = await p.evaluate(()=>{
  const skip=['CHAT','XM','PDF','DOCX','RTF','URL','AI','https','http'];
  const txt=[...document.querySelectorAll('.bubble,.toast,#toast,.mini,.d,.n,.splash-tag')].map(e=>e.innerText||'').join(' ');
  const m=txt.match(/[A-Za-z][A-Za-z'.:_/-]{3,}/g)||[];
  return [...new Set(m)].filter(w=>!skip.some(s=>w===s));
});
out.overflow = await p.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:window.innerWidth}));
out.errs=errs;
console.log(JSON.stringify(out,null,1));
await b.close();})();
