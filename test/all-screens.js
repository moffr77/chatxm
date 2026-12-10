const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots4'; fs.mkdirSync(S,{recursive:true});
const APP='file://'+process.env.HOME+'/chatxm/assets/www/index.html';
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
 p.on('console',m=>{ if(m.type()==='error') errs.push(m.text().slice(0,120)); });
 await p.goto(APP,{waitUntil:'load'});
 await sleep(320); await p.screenshot({path:S+'/01-splash.png'});
 await sleep(900); await p.screenshot({path:S+'/02-chat-empty.png'});
 const out={};
 out.focused=await p.evaluate(()=>document.activeElement&&document.activeElement.id);

 // typing state + long reply
 await p.evaluate(()=>window.__xm.send('اعطني 5 نقاط قصيرة عن فوائد القراءة'));
 await sleep(500); await p.screenshot({path:S+'/03-typing.png'});
 for(let i=0;i<40;i++){ await sleep(1000); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 out.longReply=await p.evaluate(()=>{ const bs=document.querySelectorAll('.msg.ai .bubble'); return bs.length?bs[bs.length-1].innerText.length:0; });
 await p.screenshot({path:S+'/04-long-reply.png'});

 // error state (service unreachable)
 await p.evaluate(()=>{ window.__realFetch=window.fetch; window.fetch=function(){ return Promise.reject(new Error('offline')); }; });
 await p.evaluate(()=>window.__xm.send('اختبار الخطأ'));
 for(let i=0;i<20;i++){ await sleep(500); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 await sleep(300); await p.screenshot({path:S+'/05-error.png'});
 await p.evaluate(()=>{ window.fetch=window.__realFetch; });

 // file add (text) + files screen
 await p.evaluate(()=>window.__xm.addFile(new File(['سطر تجريبي للملف النصي في Chat Xm.'],'ملاحظة.txt',{type:'text/plain'})));
 await sleep(600);
 await p.evaluate(()=>window.__xm.route('files')); await sleep(400);
 await p.screenshot({path:S+'/06-files.png'});

 // favourite
 await p.evaluate(()=>{ const b=document.querySelector('.msg.ai .mini[data-act="fav"]'); if(b) b.click(); });
 await sleep(300);
 await p.evaluate(()=>window.__xm.route('fav')); await sleep(400);
 out.favs=await p.evaluate(()=>document.querySelectorAll('#fav-list .item').length);
 await p.screenshot({path:S+'/07-fav.png'});

 // more + settings
 await p.evaluate(()=>window.__xm.route('more')); await sleep(400);
 await p.screenshot({path:S+'/08-more.png'});
 await p.evaluate(()=>{ const c=document.querySelector('.settings-card'); if(c) c.scrollIntoView({block:'center'}); });
 await sleep(400); await p.screenshot({path:S+'/09-settings.png'});

 // image sheet
 await p.evaluate(()=>{ window.__xm.route('more'); window.__xm.openSheet('img-sheet'); }); await sleep(300);
 await p.evaluate(()=>{ document.querySelector('#img-prompt').value='اعملي صورة قطة بتاكل بيتزا'; window.__xm.genImage(); });
 for(let i=0;i<50;i++){ await sleep(1000); const w=await p.evaluate(()=>(document.querySelector('#img-out img')||{}).naturalWidth||0); if(w>0) break; }
 await sleep(300); await p.screenshot({path:S+'/10-imgsheet.png'});
 out.img=await p.evaluate(()=>(document.querySelector('#img-out img')||{}).naturalWidth||0);

 // vision
 await p.evaluate(()=>window.__xm.closeSheets());
 const b64=fs.readFileSync(process.env.HOME+'/chatxm/assets/www/img/mascot.jpg').toString('base64');
 await p.evaluate((d)=>{ window.__xm.route('chat'); window.__xm.send('الصورة دي فيها إيه؟ جملة واحدة', d); }, 'data:image/jpeg;base64,'+b64);
 for(let i=0;i<40;i++){ await sleep(1000); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 await sleep(300); await p.screenshot({path:S+'/11-vision.png'});

 // voice state (mic button pressed, bridge absent)
 await p.evaluate(()=>{ document.querySelector('#btn-mic').click(); }); await sleep(600);
 await p.screenshot({path:S+'/12-voice.png'});

 out.errors=errs.slice(0,6);
 console.log(JSON.stringify(out,null,1));
 await b.close();
})();
