const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/final2'; fs.mkdirSync(S,{recursive:true});
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(1400);
 const b64=fs.readFileSync(process.env.HOME+'/chatxm/assets/www/img/mascot.jpg').toString('base64');
 await p.evaluate((d)=>{ window.__xm.send('الصورة دي فيها إيه؟ جملة واحدة', d); }, 'data:image/jpeg;base64,'+b64);
 for(let i=0;i<40;i++){ await sleep(1000); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 await sleep(300); await p.screenshot({path:S+'/vision.png'});
 // toast must clear on navigation
 await p.evaluate(()=>window.__xm.addFile(new File(['ملف تجريبي'],'ملاحظة.txt',{type:'text/plain'})));
 await sleep(500);
 await p.evaluate(()=>window.__xm.route('more')); await sleep(500);
 const out={ toastOn: await p.evaluate(()=>{ const t=document.querySelector('#toast'); return t? t.classList.contains('on'):false; }) };
 await p.screenshot({path:S+'/more.png'});
 await p.evaluate(()=>window.__xm.route('files')); await sleep(400);
 await p.screenshot({path:S+'/files.png'});
 out.errors=errs;
 console.log(JSON.stringify(out));
 await b.close();
})();
