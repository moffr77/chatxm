const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:8000});
const r = await p.evaluate(async ()=>{
  await document.fonts.ready;
  const fam = getComputedStyle(document.body).fontFamily;
  const probe = (t) => {
    const c=document.createElement('canvas').getContext('2d');
    c.font='32px '+fam; const w1=c.measureText(t).width;
    c.font='32px monospace'; const w2=c.measureText(t).width;
    return {t, w1:+w1.toFixed(1), w2:+w2.toFixed(1)};
  };
  const s=document.createElement('span');
  s.style.cssText='position:fixed;top:0;left:0;font:32px '+fam+';background:#000;color:#fff;padding:6px';
  s.textContent='أهلاً بيك 👋 ✓';
  document.body.appendChild(s);
  return {fam, probes:[probe('👋'),probe('أهلاً'),probe('✓')], box:{w:s.getBoundingClientRect().width,h:s.getBoundingClientRect().height}};
});
console.log(JSON.stringify(r));
await p.screenshot({path:'/tmp/tofu.png'});
await b.close();})();
