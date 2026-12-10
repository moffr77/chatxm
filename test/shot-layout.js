const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/lay';
require('fs').mkdirSync(S,{recursive:true});
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(1400);
 await p.evaluate(()=>window.__xm.route('more')); await sleep(400);
 await p.screenshot({path:S+'/more-top.png'});
 await p.evaluate(()=>{ const c=document.querySelector('.settings-card'); if(c) c.scrollIntoView({block:'center'}); });
 await sleep(400); await p.screenshot({path:S+'/settings.png'});
 await p.evaluate(()=>{ const s=document.querySelector('#scr-more'); s.scrollTop = s.scrollHeight; });
 await sleep(500); await p.screenshot({path:S+'/more-bottom.png'});
 await p.evaluate(()=>{ window.__xm.openSheet('img-sheet'); }); await sleep(400);
 await p.evaluate(()=>{ document.querySelector('#img-prompt').value='قطة بتاكل بيتزا'; window.__xm.genImage(); });
 let w=0; for(let i=0;i<80;i++){ await sleep(1000); w=await p.evaluate(()=>(document.querySelector('#img-out img')||{}).naturalWidth||0); if(w>0) break; }
 await sleep(300); await p.screenshot({path:S+'/imgsheet.png'});
 console.log('img', w);
 await b.close();
})();
