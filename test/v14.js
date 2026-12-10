const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots14'; fs.mkdirSync(S,{recursive:true});
const APP='file://'+process.env.HOME+'/chatxm/assets/www/index.html';
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errs=[]; p.on('pageerror',e=>errs.push('PAGEERROR '+String(e).slice(0,140)));
 p.on('console',m=>{ if(m.type()==='error') errs.push('CONSOLE '+m.text().slice(0,140)); });
 const out={};
 await p.goto(APP,{waitUntil:'load'});
 await sleep(1200);
 await p.screenshot({path:S+'/01-chat.png'});

 // ---- plain question: measure time to first visible text
 const t0=Date.now();
 await p.evaluate(()=>window.__xm.send('اكتب لي 3 فوائد قصيرة للقراءة'));
 let ttft=null;
 for(let i=0;i<120;i++){
   await sleep(100);
   const n=await p.evaluate(()=>{ const bs=document.querySelectorAll('.msg.ai .bubble'); return bs.length?bs[bs.length-1].innerText.length:0; });
   if(n>2){ ttft=Date.now()-t0; break; }
 }
 for(let i=0;i<120;i++){ await sleep(250); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 const t1=Date.now()-t0;
 out.plain={ttft, total:t1, len:await p.evaluate(()=>{ const bs=document.querySelectorAll('.msg.ai .bubble'); return bs.length?bs[bs.length-1].innerText.length:0; })};
 await p.screenshot({path:S+'/02-plain.png'});

 // ---- image request typed in chat
 const t2=Date.now();
 await p.evaluate(()=>window.__xm.send('اعملي صورة لبنت مصريه'));
 let firstImg=null;
 for(let i=0;i<300;i++){
   await sleep(500);
   const has=await p.evaluate(()=>!!document.querySelector('.msg.ai img'));
   if(has){ firstImg=Date.now()-t2; break; }
   const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled);
   if(!d && !has) break;
 }
 for(let i=0;i<20;i++){ await sleep(500); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 out.image={ms:firstImg, total:Date.now()-t2};
 out.imgInfo=await p.evaluate(()=>{
   const im=document.querySelector('.msg.ai img');
   if(!im) return null;
   const m=document.querySelectorAll('.msg.ai');
   const last=m[m.length-1];
   return {src:(im.getAttribute('src')||'').slice(0,40), w:im.naturalWidth, h:im.naturalHeight, cap:(last.querySelector('.cap')||{}).innerText||'', txt:last.innerText.slice(0,120)};
 });
 await p.screenshot({path:S+'/03-image.png'});

 // ---- attach a text file
 await p.evaluate(()=>window.__xm.addFile(new File(['تقرير تجريبي قصير: المشروع يعمل.'],'ملاحظة.txt',{type:'text/plain'})));
 await sleep(700);
 out.attach=await p.evaluate(()=>{ const c=document.querySelector('#chips'); return c?c.innerText.slice(0,80):''; });
 await p.screenshot({path:S+'/04-attach.png'});

 // ---- save a reply
 await p.evaluate(()=>{ const b=document.querySelector('.msg.ai .mini[data-act="fav"]'); if(b) b.click(); });
 await sleep(400);
 out.favs=await p.evaluate(()=>{ try{ return JSON.parse(localStorage.getItem('xm.favs')||'[]').length; }catch(e){ return -1; } });

 // ---- settings screen
 await p.evaluate(()=>window.__xm.route('more'));
 await sleep(600);
 await p.screenshot({path:S+'/05-settings.png'});
 out.settingsText=await p.evaluate(()=>document.querySelector('#scr-more').innerText.slice(0,160));
 await p.evaluate(()=>window.__xm.route('chat'));
 await sleep(500);
 await p.screenshot({path:S+'/06-back-to-chat.png'});

 out.errs=errs.slice(0,8);
 console.log(JSON.stringify(out,null,1));
 await b.close();
})().catch(e=>{ console.log('FATAL '+e); process.exit(1); });
