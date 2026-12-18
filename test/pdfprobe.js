const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await sleep(1500);
const out=await p.evaluate(async()=>{
  pdfjsLib.GlobalWorkerOptions.workerSrc='vendor/pdf.worker.min.js';
  const res=await fetch('file:///tmp/files/test.pdf'); const buf=await res.arrayBuffer();
  const doc=await pdfjsLib.getDocument({data:new Uint8Array(buf),isEvalSupported:false,disableFontFace:true}).promise;
  const pg=await doc.getPage(1);
  const tc=await pg.getTextContent();
  return tc.items.slice(0,26).map(it=>({s:it.str,x:+it.transform[4].toFixed(1),y:+it.transform[5].toFixed(1),w:+it.width.toFixed(1)}));
});
console.log(JSON.stringify(out,null,1));
await b.close();})();
