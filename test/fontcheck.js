const puppeteer=require('puppeteer-core');
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files']});
const p=await b.newPage(); await p.setViewport({width:412,height:915});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
await new Promise(r=>setTimeout(r,1200));
const r=await p.evaluate(async()=>{
  await document.fonts.ready;
  const loaded=[...document.fonts].map(f=>f.family+':'+f.weight+':'+f.status);
  const el=document.querySelector('.ce-t');
  const cs=getComputedStyle(el);
  const sp=document.createElement('span');
  sp.style.cssText='font:400 16px "PlexArabic";position:absolute;visibility:hidden';
  sp.textContent='القاهرة';
  document.body.appendChild(sp);
  const w1=sp.getBoundingClientRect().width;
  sp.style.fontFamily='system-ui';
  const w2=sp.getBoundingClientRect().width;
  return {loaded, computed:cs.fontFamily, plexWidth:Math.round(w1), sysWidth:Math.round(w2)};
});
console.log(JSON.stringify(r,null,1));
await b.close();
})();
