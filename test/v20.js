const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots20'; fs.mkdirSync(S,{recursive:true});
const out={};
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.evaluateOnNewDocument(()=>{ window.__calls=[];
  window.ChatXmNative={ttsStatus:()=>'ar',speak:()=>{},copy:()=>{},share:()=>{},
    shareImage:(d,n)=>{window.__calls.push('shareImage:'+(n||''))},saveImage:()=>{},
    openTtsSettings:()=>{},openVoiceSettings:()=>{},listen:()=>{}};});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:5000});

await p.evaluate(async()=>{
  const r=await fetch('file:///tmp/big.txt'); const buf=await r.arrayBuffer();
  window.__big=new File([buf],'كبير.txt',{type:'text/plain'});
});
const samples=[];
const t0=Date.now();
await p.evaluate(()=>window.__xm.addFile(window.__big));
let shotDone=false;
await sleep(30);
for(let i=0;i<90;i++){
  const s=await p.evaluate(()=>{const e=document.querySelector('#progress');return {h:e.hidden,l:(document.querySelector('#progress-label')||{}).textContent,w:(document.querySelector('#progress-bar')||{}).style.width,ind:e.classList.contains('indet')};});
  samples.push({ms:Date.now()-t0,h:s.h,l:s.l,w:s.w,ind:s.ind});
  if(!shotDone && !s.h && !s.ind && parseInt(s.w)>10 && parseInt(s.w)<95){ await p.screenshot({path:S+'/12-progress-determinate.png'}); shotDone=true; }
  if(!shotDone && !s.h && s.ind){ await p.screenshot({path:S+'/12-progress-indeterminate.png'}); shotDone=true; }
  await sleep(60);
}
out.detShot=shotDone;
out.samples=samples.slice(0,16);
out.distinctLabels=[...new Set(samples.map(s=>s.l))];
out.widths=[...new Set(samples.map(s=>s.w))].slice(0,12);

out.docTests=await p.evaluate(async()=>{
  const mk=async(path,name,type)=>{const r=await fetch(path);const buf=await r.arrayBuffer();return new File([buf],name,{type:type||''});};
  const res={};
  try{const f=await mk('file:///tmp/عقد-قديم.doc','عقد-قديم.doc','application/msword');const r=await window.__xm.extractText(f);res.docxAsDoc={kind:r.kind,len:r.text.length,head:r.text.slice(0,60)};}catch(e){res.docxAsDoc={err:String(e.message)};}
  try{const f=await mk('file:///tmp/rtf-as-doc.doc','rtf-as-doc.doc','application/msword');const r=await window.__xm.extractText(f);res.rtfAsDoc={kind:r.kind,len:r.text.length,head:r.text.slice(0,60)};}catch(e){res.rtfAsDoc={err:String(e.message)};}
  try{const f=await mk('file:///tmp/word97.doc','word97.doc','application/msword');const r=await window.__xm.extractText(f);res.word97={kind:r.kind,head:r.text.slice(0,40)};}catch(e){res.word97={err:String(e.message)};}
  return res;
});

const svg="data:image/svg+xml;utf8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="700" height="700"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b0b33"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="700" height="700" fill="url(#g)"/><circle cx="350" cy="300" r="150" fill="#c4b5fd" opacity=".85"/><path d="M200 620 L350 400 L500 620 Z" fill="#a78bfa" opacity=".8"/><text x="350" y="120" font-size="54" fill="#fff" text-anchor="middle" font-family="sans-serif">CHAT XM</text></svg>');
await p.evaluate((img)=>{
  const chats=[{id:'c1',title:'صورة الأهرام',ts:Date.now(),msgs:[
    {r:'user',c:'اعملي صوره الاهرام',t:Date.now()-60000},
    {r:'ai',img:img,prompt:'الأهرامات وقت الغروب',c:'',t:Date.now()-55000}
  ]}];
  localStorage.setItem('xm.chats',JSON.stringify(chats));
  localStorage.setItem('xm.settings',JSON.stringify({theme:'dark'}));
},svg);
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:5000});
await sleep(900);
out.imgTools=await p.evaluate(()=>[...document.querySelectorAll('.msg.ai .msg-tools .mini')].map(b=>b.textContent));
out.imgBox=await p.evaluate(()=>{const i=document.querySelector('.msg.ai .bubble-img img');return i?{nw:i.naturalWidth,nh:i.naturalHeight,cw:i.clientWidth}:null;});
await p.screenshot({path:S+'/13-image-tools-dark.png'});
out.shareClick=await p.evaluate(()=>{const s=[...document.querySelectorAll('.msg.ai .msg-tools .mini')].find(b=>b.textContent.includes('شارك'));if(!s)return 'no-button';s.click();return {calls:window.__calls.slice(),toast:document.querySelector('#toast').innerText};});
await sleep(300); await p.screenshot({path:S+'/14-share-toast.png'});
await p.evaluate(()=>{document.documentElement.setAttribute('data-theme','light');window.__xm.setSettings({theme:'light'});});
await sleep(500); await p.screenshot({path:S+'/15-image-tools-light.png'});
out.overflow=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:window.innerWidth}));
out.errs=errs;
console.log(JSON.stringify(out,null,1));
await b.close();})();
