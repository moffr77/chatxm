const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file:///tmp/chatxm/assets/www/index.html';
const ANS="أهلاً يا محمد! دي إجابة فيها حاجات كتير.\n\n**أولًا**\n- نقطة أولى\n- نقطة تانية\n\n| أ | ب |\n| --- | --- |\n| ١ | ٢ |";
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:${JSON.stringify(ANS)}}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security','--lang=ar-EG']});
for(const [w,h,tag] of [[800,360,'land'],[360,640,'small'],[1366,768,'desk']]){
  for(const theme of ['dark','light']){
    const p=await b.newPage();
    await p.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<900,hasTouch:w<900});
    await p.evaluateOnNewDocument(MOCK);
    await p.evaluateOnNewDocument(`localStorage.setItem('xm.settings',JSON.stringify({server:'',name:'محمد',instr:'',tts:true,egy:true,model:'xm-smart',theme:'${theme}',ttsRate:1}));localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'م',ts:Date.now(),model:'xm-smart',msgs:[{r:'user',c:'سؤال عن حاجة مهمة شوية',t:Date.now()},{r:'ai',c:${JSON.stringify(ANS)},t:Date.now(),tFirst:900}]}]));localStorage.setItem('xm.cur','c1');`);
    await p.goto(URL,{waitUntil:'load'}); await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'load'}); await sleep(1500);
    await p.screenshot({path:`/tmp/final/z-${tag}-${theme}.png`});
    await p.close();
  }
}
await b.close(); console.log('done');
})();
