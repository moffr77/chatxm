const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files']});
 const p=await b.newPage();
 p.on('response', async r=>{ if(/workers\.dev/.test(r.url())) { let t=''; try{ t=(await r.text()).slice(0,200);}catch(e){t='<no body>'} console.log('RESP', r.status(), r.url().slice(0,80), t); } });
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 const t0=Date.now();
 const r = await p.evaluate(async()=>{
   const t=Date.now();
   try{
     const res = await fetch('https://chatxm-ai.moffr77.workers.dev/v1/images/generations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:'قطة لطيفة بتلعب في حديقة, photorealistic',n:1,size:'1024x1024'})});
     const txt = await res.text();
     return {status:res.status, ms:Date.now()-t, len:txt.length, head:txt.slice(0,150)};
   }catch(e){ return {err:String(e), ms:Date.now()-t}; }
 });
 console.log(JSON.stringify(r,null,1), 'total', Date.now()-t0);
 await b.close();
})();
