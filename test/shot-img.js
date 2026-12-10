const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(1600);
 await p.evaluate(()=>{ window.__xm.openSheet('img-sheet'); });
 await sleep(400);
 await p.evaluate(()=>{ document.querySelector('#img-prompt').value='قطة لطيفة بتقرا كتاب تحت ضوء ذهبي'; window.__xm.genImage(); });
 let w=0;
 for(let i=0;i<50;i++){ await sleep(1000); w=await p.evaluate(()=>(document.querySelector('#img-out img')||{}).naturalWidth||0); if(w>0){ console.log('OK', i+1+'s', w); break; } }
 await sleep(400); await p.screenshot({path:'/tmp/shots/10-imagegen.png'});
 await b.close();
})();
