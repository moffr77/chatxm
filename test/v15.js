const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots15'; fs.mkdirSync(S,{recursive:true});
const APP='file://'+process.env.HOME+'/chatxm/assets/www/index.html';
const b64=fs.readFileSync('/downloads/image-9939f455.jpg').toString('base64');
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errs=[]; p.on('pageerror',e=>errs.push('PE '+String(e).slice(0,120)));
 await p.goto(APP,{waitUntil:'load'}); await sleep(1000);
 const t0=Date.now();
 await p.evaluate(async (b64)=>{ const bin=atob(b64); const u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
   const f=new File([u],'shot.jpg',{type:'image/jpeg'}); window.__xm.addFile(f); }, b64);
 let ok=null;
 for(let i=0;i<180;i++){ await sleep(500);
   const st=await p.evaluate(()=>{ const bs=document.querySelectorAll('.msg.ai .bubble'); const last=bs.length?bs[bs.length-1].innerText:''; return {last, busy:document.querySelector('#btn-send').disabled}; });
   if(st.last && st.last.length>15 && !/بقرا|مش قادر|الخدمة واقعة/.test(st.last)){ ok=st.last; break; }
   if(!st.busy && st.last && st.last.length>5){ ok=st.last; break; }
 }
 console.log(JSON.stringify({ms:Date.now()-t0, reply:(ok||'').slice(0,220), errs},null,1));
 await p.screenshot({path:S+'/vision.png'});
 await b.close();
})().catch(e=>{console.log('FATAL '+e);process.exit(1);});
