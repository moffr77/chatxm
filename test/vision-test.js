const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 p.on('console',m=>{ if(m.type()==='error') console.log('CONSOLE', m.text().slice(0,160)); });
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(1600);
 const b64 = fs.readFileSync(process.env.HOME+'/chatxm/assets/www/img/mascot.jpg').toString('base64');
 const t0=Date.now();
 await p.evaluate((d)=>{ window.__xm.route('chat'); window.__xm.send('الصورة دي فيها إيه؟ جملة واحدة', d); }, 'data:image/jpeg;base64,'+b64);
 let out=null;
 for(let i=0;i<50;i++){
   await sleep(1000);
   const st=await p.evaluate(()=>{ const bs=document.querySelectorAll('.msg.ai .bubble'); return {busy:document.querySelector('#btn-send').disabled, n:bs.length, last: bs.length? bs[bs.length-1].innerText : ''}; });
   if(!st.busy && st.n>0 && st.last){ out={secs:((Date.now()-t0)/1000).toFixed(1), reply:st.last.slice(0,300)}; break; }
 }
 console.log(JSON.stringify(out,null,1));
 await p.screenshot({path:'/tmp/shots/11-vision.png'});
 await b.close();
})();
