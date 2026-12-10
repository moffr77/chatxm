const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots22'; fs.mkdirSync(S,{recursive:true}); fs.mkdirSync('/tmp/gen',{recursive:true});
const PROMPTS=[
  ['pyramids','اعملي صورة الاهرام وقت الغروب'],
  ['cat','صورة قطة نايمة على كنبة'],
  ['cafe','لوجو لمقهى اسمه نجمة']
];
const BATTERY=[
 'اعملي صورة الاهرام وقت الغروب','اعملي صوره الاهرام','صورة قطة نايمة على كنبة','لوجو لمقهى اسمه نجمة',
 'ارسم قطة','عايز صورة بحر','ممكن تعملي صورة شمس','صمملي بوستر لحفلة',
 'ازاي اصمم لوجو احترافي؟','اشرح لي يعني ايه تصميم جرافيك','عايز أعرف يعني ايه ذكاء اصطناعي',
 'ممكن تساعدني في كتابة ايميل؟','ايه هي عاصمة فرنسا؟','لوجو ايه اللي يناسب مقهى؟'
];
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:5000});
await sleep(300);
const battery=await p.evaluate((list)=>list.map(t=>{const r=window.__xm.imageRequest(t);return {t,img:!!r,prompt:r?r.prompt:null};}),BATTERY);
const out={battery,imgs:[],errs};
for(const [name,text] of PROMPTS){
  const t0=Date.now();
  await p.evaluate((t)=>{window.__xm.send(t);},text);
  for(let i=0;i<120;i++){
    await sleep(500);
    const st=await p.evaluate(()=>{
      const busy=document.querySelector('#btn-send').disabled;
      const imgs=[...document.querySelectorAll('.msg.ai .bubble-img img')];
      const last=imgs[imgs.length-1];
      return {busy, src:last?(last.getAttribute('src')||''):'', n:imgs.length};
    });
    if(!st.busy && st.src && st.src.startsWith('data:')){
      const b64=st.src.split(',')[1];
      fs.writeFileSync(`/tmp/gen/app-${name}.jpg`,Buffer.from(b64,'base64'));
      out.imgs.push({name,text,ms:Date.now()-t0,bytes:fs.statSync(`/tmp/gen/app-${name}.jpg`).size});
      break;
    }
    if(!st.busy && i>8 && !st.src){ out.imgs.push({name,text,fail:'no image',ms:Date.now()-t0}); break; }
  }
  await p.screenshot({path:`${S}/${name}.png`});
  await p.evaluate(()=>{document.querySelector('#btn-newchat').click();});
  await sleep(700);
}
console.log(JSON.stringify(out,null,1));
await b.close();})();
