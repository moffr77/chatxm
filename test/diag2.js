const puppeteer=require('puppeteer-core');
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
const r=await p.evaluate(()=>{
  const t=document.querySelector('.splash-title'); const cs=getComputedStyle(t); const rc=t.getBoundingClientRect();
  return {ws:cs.whiteSpace,dir:cs.direction,width:Math.round(rc.width),height:Math.round(rc.height),font:cs.fontSize,ls:cs.letterSpacing,html:t.outerHTML,
    parentW:Math.round(t.parentElement.getBoundingClientRect().width), parentDisplay:getComputedStyle(t.parentElement).display};
});
console.log(JSON.stringify(r,null,1));
await b.close();})();
