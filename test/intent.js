const puppeteer=require('puppeteer-core');
const BATTERY=[
 'اعملي صورة الاهرام وقت الغروب','اعملي صوره الاهرام','صورة قطة نايمة على كنبة','لوجو لمقهى اسمه نجمة',
 'ارسم قطة','عايز صورة بحر','ممكن تعملي صورة شمس','صمملي بوستر لحفلة','ولّدلي صورة تنين',
 'ازاي اصمم لوجو احترافي؟','اشرح لي يعني ايه تصميم جرافيك','عايز أعرف يعني ايه ذكاء اصطناعي',
 'ممكن تساعدني في كتابة ايميل؟','ايه هي عاصمة فرنسا؟','لوجو ايه اللي يناسب مقهى؟',
 'اكتبلي كود بايثون','لخصلي المقال ده','صور من رحلتي لاسكندرية كانت حلوة','انا محتاج تصميم بس مش عارف ابدأ منين'
];
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,400));
const res=await p.evaluate((list)=>list.map(t=>{const r=window.__xm.imageRequest(t);return {t,img:!!r,prompt:r?r.prompt:null};}),BATTERY);
res.forEach(r=>console.log((r.img?'IMG ':'chat')+' | '+r.t+'  =>  '+(r.prompt||'')));
await b.close();})();
