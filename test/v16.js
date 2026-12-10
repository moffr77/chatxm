const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots16'; fs.mkdirSync(S,{recursive:true});
const APP='file://'+process.env.HOME+'/chatxm/assets/www/index.html';
const shotB64=fs.readFileSync('/downloads/image-9939f455.jpg').toString('base64');
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errs=[]; p.on('pageerror',e=>errs.push('PE '+String(e).slice(0,140)));
 p.on('console',m=>{ if(m.type()==='error') errs.push('CE '+m.text().slice(0,140)); });
 const out={};
 await p.goto(APP,{waitUntil:'load'});
 await sleep(1400);
 out.theme0=await p.evaluate(()=>document.documentElement.getAttribute('data-theme'));
 await p.screenshot({path:S+'/01-empty-light.png'});

 // menu sheet (light)
 await p.click('#btn-menu'); await sleep(500);
 await p.screenshot({path:S+'/02-menu-light.png'});
 // toggle to dark
 await p.evaluate(()=>{ const b=[...document.querySelectorAll('.menu-item')].find(x=>x.getAttribute('data-act')==='theme'); b.click(); });
 await sleep(600);
 out.theme1=await p.evaluate(()=>document.documentElement.getAttribute('data-theme'));
 await p.evaluate(()=>window.__xm.closeSheets()); await sleep(400);
 await p.screenshot({path:S+'/03-empty-dark.png'});

 // settings sheet in dark
 await p.click('#btn-menu'); await sleep(300);
 await p.evaluate(()=>{ const b=[...document.querySelectorAll('.menu-item')].find(x=>x.getAttribute('data-act')==='settings'); b.click(); });
 await sleep(500); await p.screenshot({path:S+'/04-settings-dark.png'});
 await p.evaluate(()=>window.__xm.closeSheets()); await sleep(300);

 // plain question with streaming
 const t0=Date.now();
 await p.evaluate(()=>window.__xm.send('اشرح لي الفرق بين الذكاء الاصطناعي والتعلم الآلي في 5 نقاط'));
 let ttft=null;
 for(let i=0;i<150;i++){ await sleep(100);
   const n=await p.evaluate(()=>{const bs=document.querySelectorAll('.msg.ai .bubble');return bs.length?bs[bs.length-1].innerText.length:0;});
   if(n>4){ttft=Date.now()-t0;break;} }
 for(let i=0;i<200;i++){ await sleep(250); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 out.plain={ttft,total:Date.now()-t0,len:await p.evaluate(()=>{const bs=document.querySelectorAll('.msg.ai .bubble');return bs.length?bs[bs.length-1].innerText.length:0;})};
 await p.screenshot({path:S+'/05-answer-dark.png'});

 // follow-up referring back
 await p.evaluate(()=>window.__xm.send('اختصر النقطة التانية في سطر'));
 for(let i=0;i<200;i++){ await sleep(250); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 out.followup=await p.evaluate(()=>{const bs=document.querySelectorAll('.msg.ai .bubble');return bs[bs.length-1].innerText.slice(0,160);});
 await p.screenshot({path:S+'/06-followup-dark.png'});

 // image request in chat
 const t2=Date.now();
 await p.evaluate(()=>window.__xm.send('اعملي صورة لقطة مصرية على سطح بيت قديم وقت الغروب'));
 let img=null;
 for(let i=0;i<300;i++){ await sleep(500);
   const has=await p.evaluate(()=>!!document.querySelector('.msg.ai img'));
   if(has){img=Date.now()-t2;break;}
   const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled);
   if(!d && !has) break; }
 for(let i=0;i<20;i++){ await sleep(400); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 out.image={ms:img};
 await p.screenshot({path:S+'/07-image-dark.png'});

 // vision with attached photo
 const t3=Date.now();
 await p.evaluate(async (b64)=>{ const bin=atob(b64); const u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
   window.__xm.addFile(new File([u],'shot.jpg',{type:'image/jpeg'})); }, shotB64);
 for(let i=0;i<240;i++){ await sleep(500); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 out.vision={ms:Date.now()-t3, last:await p.evaluate(()=>{const bs=document.querySelectorAll('.msg.ai .bubble');return bs[bs.length-1].innerText.slice(0,140);})};
 await p.screenshot({path:S+'/08-vision-dark.png'});

 // file attach (text)
 await p.evaluate(()=>window.__xm.addFile(new File(['تقرير قصير: التطبيق شغال.'],'تقرير.txt',{type:'text/plain'})));
 for(let i=0;i<80;i++){ await sleep(400); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 out.file=await p.evaluate(()=>{const bs=document.querySelectorAll('.msg.ai .bubble');return bs[bs.length-1].innerText.slice(0,120);});
 await p.screenshot({path:S+'/09-file-dark.png'});

 // saved replies sheet
 await p.evaluate(()=>{ const b=document.querySelector('.msg.ai .mini[data-act="fav"]'); if(b) b.click(); });
 await sleep(300);
 await p.click('#btn-menu'); await sleep(300);
 await p.evaluate(()=>{ const b=[...document.querySelectorAll('.menu-item')].find(x=>x.getAttribute('data-act')==='saved'); b.click(); });
 await sleep(500); await p.screenshot({path:S+'/10-saved-dark.png'});
 await p.evaluate(()=>window.__xm.closeSheets()); await sleep(200);

 // light theme conversation
 await p.click('#btn-menu'); await sleep(250);
 await p.evaluate(()=>{ const b=[...document.querySelectorAll('.menu-item')].find(x=>x.getAttribute('data-act')==='theme'); b.click(); });
 await sleep(500);
 await p.evaluate(()=>window.__xm.closeSheets()); await sleep(400);
 await p.screenshot({path:S+'/11-conv-light.png'});

 // layout overflow check
 out.overflow=await p.evaluate(()=>{
   const bad=[];
   document.querySelectorAll('.bubble,.ce-t,.ce-s,.menu-item,.composer,.pill-btn,.pill-main,.sheet-head').forEach(e=>{
     const r=e.getBoundingClientRect();
     if(r.right>window.innerWidth+1 || r.left<-1) bad.push(e.className+':'+Math.round(r.left)+'..'+Math.round(r.right));
     if(e.scrollWidth>e.clientWidth+2 && !/bubble/.test(e.className)) bad.push('clip:'+e.className);
   });
   return bad.slice(0,8);
 });
 out.theme2=await p.evaluate(()=>document.documentElement.getAttribute('data-theme'));
 out.errs=errs.slice(0,10);
 console.log(JSON.stringify(out,null,1));
 await b.close();
})().catch(e=>{console.log('FATAL '+e);process.exit(1);});
