const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/final'; fs.mkdirSync(S,{recursive:true});
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(300); await p.screenshot({path:S+'/01-splash.png'});
 await sleep(900); await p.screenshot({path:S+'/02-chat-empty.png'});
 const out={};
 await p.evaluate(()=>window.__xm.send('اعطني 5 نقاط قصيرة عن فوائد القراءة'));
 await sleep(450); await p.screenshot({path:S+'/03-typing.png'});
 for(let i=0;i<40;i++){ await sleep(1000); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 await p.screenshot({path:S+'/04-long-reply.png'});
 await p.evaluate(()=>{ const bt=document.querySelector('.msg.ai .mini[data-act="fav"]'); if(bt) bt.click(); });
 await sleep(300);
 await p.evaluate(()=>window.__xm.route('fav')); await sleep(400);
 out.favs=await p.evaluate(()=>document.querySelectorAll('#fav-list .item').length);
 await p.screenshot({path:S+'/05-fav.png'});
 await p.evaluate(()=>window.__xm.addFile(new File(['سطر تجريبي للملف النصي في Chat Xm.'],'ملاحظة.txt',{type:'text/plain'})));
 await sleep(700);
 await p.evaluate(()=>window.__xm.route('files')); await sleep(400);
 out.files=await p.evaluate(()=>document.querySelectorAll('#file-list .item').length);
 await p.screenshot({path:S+'/06-files.png'});
 await p.evaluate(()=>window.__xm.route('more')); await sleep(400);
 await p.screenshot({path:S+'/07-more.png'});
 await p.evaluate(()=>{ const c=document.querySelector('.settings-card'); if(c) c.scrollIntoView({block:'center'}); document.querySelector('#set-tts').checked=true; });
 await sleep(400); await p.screenshot({path:S+'/08-settings.png'});
 await p.evaluate(()=>{ window.__xm.route('more'); window.__xm.openSheet('img-sheet'); }); await sleep(300);
 await p.evaluate(()=>{ document.querySelector('#img-prompt').value='اعملي صورة قطة بتاكل بيتزا'; window.__xm.genImage(); });
 for(let i=0;i<60;i++){ await sleep(1000); const w=await p.evaluate(()=>(document.querySelector('#img-out img')||{}).naturalWidth||0); if(w>0){out.img=w;break;} }
 await sleep(300); await p.screenshot({path:S+'/09-imgsheet.png'});
 await p.evaluate(()=>window.__xm.closeSheets());
 const b64=fs.readFileSync(process.env.HOME+'/chatxm/assets/www/img/mascot.jpg').toString('base64');
 await p.evaluate((d)=>{ window.__xm.route('chat'); window.__xm.send('الصورة دي فيها إيه؟ جملة واحدة', d); }, 'data:image/jpeg;base64,'+b64);
 for(let i=0;i<40;i++){ await sleep(1000); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 out.vision=await p.evaluate(()=>{ const bs=document.querySelectorAll('.msg.ai .bubble'); return bs.length?bs[bs.length-1].innerText.slice(0,110):''; });
 await p.screenshot({path:S+'/10-vision.png'});
 await p.evaluate(()=>{ window.__rf = window.fetch.bind(window); window.fetch = function(){ return Promise.reject(new Error('offline')); }; });
 await p.evaluate(()=>window.__xm.send('اختبار انقطاع الخدمة'));
 for(let i=0;i<20;i++){ await sleep(500); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 await sleep(300); await p.screenshot({path:S+'/11-error.png'});
 await p.evaluate(()=>{ window.fetch = window.__rf; });
 out.errors=errs.slice(0,5);
 console.log(JSON.stringify(out,null,1));
 await b.close();
})();
