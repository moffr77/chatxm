const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 p.on('console',m=>{ if(m.type()==='error') console.log('CONSOLE', m.text().slice(0,200)); });
 p.on('requestfailed', r=>console.log('REQFAIL', r.url().slice(0,90), (r.failure()||{}).errorText));
 p.on('response', async r=>{ if(/workers\.dev|pollinations/.test(r.url())) console.log('RESP', r.status(), r.url().slice(0,70)); });
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(1800);
 await p.evaluate(()=>{ window.__xm.openSheet('img-sheet'); });
 await sleep(400);
 await p.evaluate(()=>{ document.querySelector('#img-prompt').value='قطة لطيفة بتلعب في حديقة'; window.__xm.genImage(); });
 for(let i=0;i<40;i++){
   await sleep(1000);
   const st=await p.evaluate(()=>({has:!!document.querySelector('#img-out img'), w:(document.querySelector('#img-out img')||{}).naturalWidth||0, note:(document.querySelector('#img-out')||{}).innerText||''}));
   if(st.has && st.w>0){ console.log('IMAGE OK', i+1+'s', st.w); await p.screenshot({path:'/tmp/shots/10-imagegen.png'}); break; }
   if(i%5===0) console.log(i+1, JSON.stringify(st.note.slice(0,90)));
 }
 await b.close();
})();
