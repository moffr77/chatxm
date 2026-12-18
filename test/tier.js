const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files']});
const p=await b.newPage();
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await sleep(1700);
const out=await p.evaluate(()=>{
  const qs=['مرحبا','ازي حالك','والفرق؟','اشرح لي بالتفصيل الفرق بين التشفير المتماثل وغير المتماثل، وقارن بينهم في الأداء والأمان، وكمان اكتب مثال كود بايثون يوضح الفرق','احسب تكامل x^2 من 0 ل 1','ايه عاصمة مصر','اكتب لي كود بايثون يقرا ملف CSV ويطبع عدد السطور','عاوز اعرف السعر النهاردة','ممكن تساعدني في حاجة بسيطة؟'];
  return qs.map(t=>[t.slice(0,40), window.__xm.tier(t)]);
});
console.log(JSON.stringify(out,null,1));
await b.close();})();
