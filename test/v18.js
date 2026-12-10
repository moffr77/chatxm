const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots19'; fs.mkdirSync(S,{recursive:true});
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'}); await sleep(1500);
await p.screenshot({path:S+'/01-empty-dark.png'});
await p.evaluate(()=>window.__xm.send('ايه آخر أخبار الذكاء الاصطناعي النهاردة؟ وهات المصادر'));
for(let i=0;i<400;i++){await sleep(300); if(!(await p.evaluate(()=>document.querySelector('#btn-send').disabled))) break;}
const ans=await p.evaluate(()=>{const bs=document.querySelectorAll('.msg.ai .bubble');return bs[bs.length-1].innerText;});
await sleep(400); await p.screenshot({path:S+'/02-news-dark.png'});
const links=await p.evaluate(()=>[...document.querySelectorAll('.msg.ai .bubble a')].map(a=>a.href).slice(0,4));
await p.evaluate(()=>{document.documentElement.setAttribute('data-theme','light'); window.__xm.setSettings({theme:'light'});});
await sleep(500); await p.screenshot({path:S+'/03-news-light.png'});
await p.click('#btn-newchat'); await sleep(600); await p.screenshot({path:S+'/04-empty-light.png'});
console.log(JSON.stringify({ans:ans.slice(0,300),links,errs},null,1));
await b.close();})();
