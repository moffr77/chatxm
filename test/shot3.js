const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots18'; fs.mkdirSync(S,{recursive:true});
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'}); await sleep(1400);
await p.screenshot({path:S+'/a-empty-dark.png'});
await p.evaluate(()=>window.__xm.send('اعمل لي صورة قطة شيرازي على شباك في القاهرة وقت الغروب'));
for(let i=0;i<300;i++){await sleep(300); if(await p.evaluate(()=>!!document.querySelector('.msg.ai .bubble-img img'))) break;}
await sleep(400); await p.screenshot({path:S+'/b-conv-dark.png'});
await p.evaluate(()=>{document.documentElement.setAttribute('data-theme','light');});
await p.evaluate(()=>window.__xm.setSettings({theme:'light'})); await sleep(400);
await p.click('#btn-newchat'); await sleep(500);
await p.screenshot({path:S+'/c-empty-light.png'});
await b.close(); console.log('shots ok');})();
