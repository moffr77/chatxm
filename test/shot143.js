const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},savePdf:()=>{},printHtml:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`(function(){var real=window.fetch.bind(window);window.fetch=function(u,o){var s=String(u);if(s.indexOf('/v1/chat/completions')<0)return real(u,o);var enc=new TextEncoder();var stream=new ReadableStream({start:function(c){setTimeout(function(){c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"بكتب الرد دلوقتي"}}]}\\n\\n'));},4000);}});return Promise.resolve(new Response(stream,{status:200,headers:{'content-type':'event-stream'}}));};})();`;
const SEED = {
  id:'c1', title:'محادثة الدولار', ts:Date.now(),
  msgs:[
    {r:'user', c:'سعر الدولار النهاردة كام؟'},
    {r:'ai', c:'الدولار استقر عند 54.22 جنيه في البنك المركزي النهاردة.'},
    {r:'user', c:'', img:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
     desc:'صورة فيها لوحة إعلانات زرقاء مكتوب عليها «عروض الصيف» في شارع واسع.'}
  ]
};
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(500);
await p.evaluate((seed)=>{ localStorage.clear(); localStorage.setItem('xm.chats', JSON.stringify([seed])); }, SEED);
await p.reload({waitUntil:'load'}); await sleep(1500);
await p.evaluate(()=>{const i=document.querySelector('#input'); i.value='استنى شوية'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#btn-send').click();});
await sleep(900);
await p.screenshot({path:'/downloads/typing-fab.png'});
console.log('shot ok');
await b.close();
})();
