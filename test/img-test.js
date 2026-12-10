const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',
  args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(1500);
 await p.evaluate(()=>{window.__xm.route('chat');window.__xm.openSheet('img-sheet');});
 const out={};
 await p.evaluate(()=>{document.querySelector('#img-prompt').value='قطة على السطح وقت الغروب';window.__xm.genImage();});
 await sleep(6000);
 out.limitPath=await p.evaluate(()=>{
   const o=document.querySelector('#img-out');
   return {hasImg:!!o.querySelector('img'), note:(o.innerText||'').slice(0,90)};
 });
 await sleep(45000);
 await p.evaluate(()=>{document.querySelector('#img-out').innerHTML='';window.__xm.genImage();});
 for(let i=0;i<40;i++){
   await sleep(1000);
   const st=await p.evaluate(()=>{
     const im=document.querySelector('#img-out img');
     return {src:im?im.src.slice(0,12):'', w:im?im.naturalWidth:0, note:(document.querySelector('#img-out').innerText||'').slice(0,60)};
   });
   if(st.w>0){out.gen={ok:true,src:st.src,w:st.w,secs:i+1};break;}
   if(/الحد/.test(st.note)){out.gen={ok:false,note:st.note};break;}
 }
 await p.screenshot({path:'/tmp/shots/10-imagegen.png'});
 console.log(JSON.stringify(out,null,2));
 await b.close();
})().catch(e=>{console.error('FATAL',e);process.exit(1);});
