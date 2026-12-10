const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots3'; fs.mkdirSync(S,{recursive:true});
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(1700);
 await p.evaluate(()=>window.__xm.route('more')); await sleep(400);
 await p.evaluate(()=>{ const c=document.querySelector('.settings-card'); if(c) c.scrollIntoView({block:'center'}); });
 await sleep(500);
 await p.evaluate(()=>{ document.querySelector('#set-tts').checked=true; document.querySelector('#set-egy').checked=false; });
 await sleep(200);
 await p.screenshot({path:S+'/settings.png'});
 const b64=fs.readFileSync(process.env.HOME+'/chatxm/assets/www/img/mascot.jpg').toString('base64');
 await p.evaluate((d)=>{ window.__xm.route('chat'); window.__xm.send('الصورة دي فيها إيه؟ جملة واحدة', d); }, 'data:image/jpeg;base64,'+b64);
 for(let i=0;i<40;i++){ await sleep(1000); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 await sleep(300);
 await p.screenshot({path:S+'/vision.png'});
 await p.evaluate(()=>window.__xm.route('more')); await sleep(300);
 await p.evaluate(()=>{ window.__xm.openSheet('img-sheet'); }); await sleep(300);
 await p.evaluate(()=>{ document.querySelector('#img-prompt').value='اعملي صورة قطة بتاكل بيتزا'; window.__xm.genImage(); });
 for(let i=0;i<50;i++){ await sleep(1000); const w=await p.evaluate(()=>(document.querySelector('#img-out img')||{}).naturalWidth||0); if(w>0) break; }
 await sleep(300);
 await p.screenshot({path:S+'/imgsheet.png'});
 console.log('done');
 await b.close();
})();
