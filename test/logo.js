const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files']});
const p=await b.newPage();await p.setViewport({width:412,height:200,deviceScaleFactor:3});
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await sleep(1800);
await p.screenshot({path:'/tmp/final/k0.png'});
await p.addStyleTag({content:'.brand-mark,.ce-mark,.splash-mark img,.about-brand img{filter:hue-rotate(150deg) saturate(1.25) brightness(1.05)}'});
await sleep(300);
await p.screenshot({path:'/tmp/final/k1.png'});
await p.addStyleTag({content:'.brand-mark,.ce-mark,.splash-mark img,.about-brand img{filter:hue-rotate(170deg) saturate(1.35) brightness(1.1) !important}'});
await sleep(300);
await p.screenshot({path:'/tmp/final/k2.png'});
await b.close();})();
