const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 let bodies=[];
 p.on('request',r=>{ if(r.url().includes('/chat/completions')) bodies.push({url:r.url().slice(0,55), len:(r.postData()||'').length, hasImg:(r.postData()||'').includes('image_url')}); });
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(1500);
 const b64=fs.readFileSync(process.env.HOME+'/chatxm/assets/www/img/mascot.jpg').toString('base64');
 await p.evaluate((d)=>{ window.__xm.send('الصورة دي فيها إيه؟ جملة واحدة', d); }, 'data:image/jpeg;base64,'+b64);
 for(let i=0;i<40;i++){ await sleep(1000); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 const out={};
 out.requests=bodies;
 out.reply=await p.evaluate(()=>{ const bs=document.querySelectorAll('.msg.ai .bubble'); return bs.length?bs[bs.length-1].innerText.slice(0,140):''; });
 out.favBefore=await p.evaluate(()=>window.__xm.state().favs.length);
 out.favClick=await p.evaluate(()=>{ const b=document.querySelector('.msg.ai .mini[data-act="fav"]'); if(!b) return 'no button'; b.click(); return 'clicked'; });
 await sleep(300);
 out.favAfter=await p.evaluate(()=>window.__xm.state().favs.length);
 console.log(JSON.stringify(out,null,1));
 await b.close();
})();
