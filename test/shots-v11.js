const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots';
fs.mkdirSync(S,{recursive:true});
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(700); await p.screenshot({path:S+'/01-splash.png'});
 await sleep(1300); await p.screenshot({path:S+'/02-home.png'});
 await p.evaluate(()=>window.__xm.route('chat')); await sleep(350); await p.screenshot({path:S+'/03-chat-empty.png'});
 await p.evaluate(()=>window.__xm.send('اكتب جملة واحدة قصيرة عن القاهرة')); 
 for(let i=0;i<30;i++){ await sleep(1000); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 await sleep(400); await p.screenshot({path:S+'/04-chat-reply.png'});
 await p.evaluate(()=>window.__xm.route('more')); await sleep(400); await p.screenshot({path:S+'/07-more.png'});
 await p.evaluate(()=>window.__xm.renderModelSheet()); await sleep(400); await p.screenshot({path:S+'/08-models.png'});
 await p.evaluate(()=>{ window.__xm.closeSheets(); window.__xm.openSheet('img-sheet'); }); await sleep(400);
 await p.evaluate(()=>{ document.querySelector('#img-prompt').value='قط لطيف بيقرا كتاب تحت ضوء ذهبي'; window.__xm.genImage(); });
 for(let i=0;i<40;i++){ await sleep(1000); const w=await p.evaluate(()=>(document.querySelector('#img-out img')||{}).naturalWidth||0); if(w>0) break; }
 await sleep(300); await p.screenshot({path:S+'/10-imagegen.png'});
 await p.evaluate(()=>{ window.__xm.closeSheets(); window.__xm.route('files'); }); await sleep(400); await p.screenshot({path:S+'/05-files.png'});
 await b.close();
 console.log('shots done');
})();
