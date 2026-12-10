const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots2';
require('fs').mkdirSync(S,{recursive:true});
(async()=>{
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
 const p=await b.newPage();
 await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errs=[];
 p.on('console',m=>{ if(m.type()==='error') errs.push(m.text().slice(0,160)); });
 p.on('pageerror',e=>errs.push('pageerror '+String(e).slice(0,160)));
 await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'load'});
 await sleep(1600);
 const out={};
 out.active = await p.evaluate(()=>document.querySelector('.screen.active').id);
 out.focused = await p.evaluate(()=>document.activeElement && document.activeElement.id);
 out.modelChip = await p.evaluate(()=>!!document.querySelector('#btn-model'));
 out.homeScreen = await p.evaluate(()=>!!document.querySelector('#scr-home'));
 out.tabs = await p.evaluate(()=>Array.from(document.querySelectorAll('.tab')).map(t=>t.dataset.tab));
 await p.screenshot({path:S+'/01-chat-empty.png'});
 // real Arabic chat
 await p.evaluate(()=>window.__xm.send('اكتب جملة واحدة قصيرة عن القاهرة'));
 for(let i=0;i<40;i++){ await sleep(1000); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
 const reply = await p.evaluate(()=>{ const bs=document.querySelectorAll('.msg.ai .bubble'); return bs.length? bs[bs.length-1].innerText : ''; });
 out.reply = reply.slice(0,200);
 out.replyClean = !/[\uFFFD]/.test(reply) && /[\u0600-\u06FF]/.test(reply);
 await p.screenshot({path:S+'/02-chat-reply.png'});
 // more screen
 await p.evaluate(()=>window.__xm.route('more')); await sleep(400);
 out.featureCards = await p.evaluate(()=>document.querySelectorAll('#feature-grid .fcard').length);
 out.serverField = await p.evaluate(()=>!!document.querySelector('#set-server'));
 await p.screenshot({path:S+'/03-more.png'});
 // image generation
 await p.evaluate(()=>{ window.__xm.openSheet('img-sheet'); });
 await sleep(300);
 await p.evaluate(()=>{ document.querySelector('#img-prompt').value='اعملي صورة قطة بتاكل بيتزا'; window.__xm.genImage(); });
 let w=0;
 for(let i=0;i<60;i++){ await sleep(1000); w=await p.evaluate(()=>(document.querySelector('#img-out img')||{}).naturalWidth||0); if(w>0) break; }
 out.imageWidth=w;
 await p.screenshot({path:S+'/04-imagegen.png'});
 // file guards
 out.guards = await p.evaluate(async()=>{
   const mk=(name,type,bytes)=>new File([new Uint8Array(bytes)],name,{type});
   const res={};
   try { await window.__xm.extractText(mk('a.jpg','image/jpeg',[0xff,0xd8,0xff,0xe0,1,2,3])); res.img='accepted'; }
   catch(e){ res.img=String(e.message); }
   try { await window.__xm.extractText(mk('a.bin','application/octet-stream',[0,1,2,3,255,254])); res.bin='accepted'; }
   catch(e){ res.bin=String(e.message); }
   try { const r=await window.__xm.extractText(new File(['مرحبا بالعالم'],'a.txt',{type:'text/plain'})); res.txt=r.text; }
   catch(e){ res.txt='ERR '+e.message; }
   return res;
 });
 out.errors=errs.slice(0,6);
 console.log(JSON.stringify(out,null,1));
 await b.close();
})();
