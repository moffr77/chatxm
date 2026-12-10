const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots2'; fs.mkdirSync(S,{recursive:true});
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(1600);
 const out={};
 await p.evaluate(()=>window.__xm.route('more')); await sleep(400);
 out.cards = await p.evaluate(()=>document.querySelectorAll('#feature-grid .fcard').length);
 out.toolGrid = await p.evaluate(()=>!!document.querySelector('#tool-grid'));
 await p.screenshot({path:S+'/03-more.png'});
 // vision through the attach path
 const b64=fs.readFileSync(process.env.HOME+'/chatxm/assets/www/img/mascot.jpg').toString('base64');
 await p.evaluate((d)=>{ window.__xm.route('chat'); window.__xm.send('الصورة دي فيها إيه؟ جملة واحدة', d); }, 'data:image/jpeg;base64,'+b64);
 for(let i=0;i<40;i++){ await sleep(1000); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 out.vision = await p.evaluate(()=>{ const bs=document.querySelectorAll('.msg.ai .bubble'); return bs.length? bs[bs.length-1].innerText.slice(0,160):''; });
 await p.screenshot({path:S+'/05-vision.png'});
 out.errors=errs.slice(0,4);
 console.log(JSON.stringify(out,null,1));
 await b.close();
})();
