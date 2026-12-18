const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const REPLY = "ده مثال بسيط:\n\n1. افتح الإعدادات\n2. اختار الشبكة\n3. جرب تاني\n\n```js\nconst x = 1;\nconsole.log(x);\n```\n\n**ملاحظة:** التفاصيل هنا https://example.com/docs وكمان [دليل المستخدم](https://example.com/guide).";
const MOCK=`const of=window.fetch;window.fetch=function(u,o){const s=String(u);if(s.includes('/v1/chat/completions'))return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:${JSON.stringify(REPLY)}}}]}),{status:200,headers:{'content-type':'application/json'}}));return of(u,o);};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
const p=await b.newPage();await p.setViewport({width:412,height:915,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await p.evaluateOnNewDocument(BRIDGE);await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await p.evaluate(()=>localStorage.clear());await p.reload({waitUntil:'load'});await sleep(1700);
await p.evaluate(()=>window.__xm.send('اعمل لي خطوات'));
await sleep(2000);
await p.screenshot({path:'/tmp/final/g08-md.png'});
console.log(JSON.stringify({errs}));
await b.close();})();
