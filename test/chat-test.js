const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/ct'; require('fs').mkdirSync(S,{recursive:true});
const phrases = JSON.parse(process.argv[2] || '[]');
const wantShots = process.argv[3] === 'shots';
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(1400);
 const out=[];
 for (const ph of phrases) {
   const before = await p.evaluate(()=>document.querySelectorAll('.msg').length);
   await p.evaluate((t)=>window.__xm.send(t), ph);
   let res={phrase:ph};
   for (let i=0;i<70;i++){
     await sleep(1000);
     const st = await p.evaluate((n)=>{
       const msgs=[...document.querySelectorAll('.msg')].slice(n);
       const img=msgs.map(m=>m.querySelector('img')).filter(Boolean).pop();
       const last=msgs.filter(m=>m.classList.contains('ai')).pop();
       return {imgs: document.querySelectorAll('.msg img').length, w: img? img.naturalWidth:0,
               txt: last? last.innerText.replace(/\s+/g,' ').slice(0,110):'', busy: document.querySelector('#btn-send').disabled};
     }, before);
     if (!st.busy) { res.img=st.w; res.text=st.txt; res.totalImgs=st.imgs; break; }
   }
   out.push(res);
 }
 console.log(JSON.stringify({out, errs}, null, 1));
 await p.screenshot({path:S+'/chat.png', fullPage:false});
 await b.close();
})();
