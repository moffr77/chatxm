const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(1400);
 await p.evaluate(()=>{ window.__xm.route('more'); window.__xm.openSheet('img-sheet'); });
 await sleep(500);
 await p.screenshot({path:'/tmp/lay/imgsheet-only.png'});
 const m = await p.evaluate(()=>{
   const row=document.querySelector('#style-row'); const sh=document.querySelector('#img-sheet .sheet');
   const r1=row.getBoundingClientRect(), r2=sh.getBoundingClientRect();
   return {rowW:Math.round(r1.width), rowLeft:Math.round(r1.left), rowRight:Math.round(r1.right), sheetLeft:Math.round(r2.left), sheetRight:Math.round(r2.right), scrollW:row.scrollWidth, clientW:row.clientWidth};
 });
 console.log(JSON.stringify(m));
 await b.close();
})();
