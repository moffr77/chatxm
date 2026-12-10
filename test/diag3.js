const puppeteer=require('puppeteer-core');
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,300));
const r=await p.evaluate(()=>{const t=document.querySelector('.splash-title');const rc=t.getBoundingClientRect();return {w:Math.round(rc.width),h:Math.round(rc.height)};});
await p.screenshot({path:'/tmp/shots21/05-splash-fixed.png'});
console.log(JSON.stringify(r));
await b.close();})();
