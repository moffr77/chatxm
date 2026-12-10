const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',
   args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await new Promise(r=>setTimeout(r,700));
 await p.screenshot({path:'/tmp/shots/01-splash.png'});
 await new Promise(r=>setTimeout(r,1200));
 await p.screenshot({path:'/tmp/shots/02-home.png'});
 await b.close();
})();
