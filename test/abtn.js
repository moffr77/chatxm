const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.__clicks=[];window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{window.__clicks.push('listen');},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const many=[{r:'user',c:'سؤال تجريبي',t:Date.now()-20000},{r:'ai',c:'رد تجريبي',t:Date.now()-10000}];
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
for(const theme of ['dark','light']){
 const p=await b.newPage();
 await p.setViewport({width:360,height:640,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument(BRIDGE);
 await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
 await p.evaluate(`localStorage.setItem('xm.theme','${theme}');localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'تجربة',ts:Date.now(),model:'xm-smart',msgs:${JSON.stringify(many)}}]));localStorage.setItem('xm.cur','c1');`);
 await p.reload({waitUntil:'load'}); await sleep(1400);
 const res=await p.evaluate(()=>{
   const out={inputs:[]};
   document.querySelectorAll('input[type=file]').forEach(i=>{out.inputs.push(i.id||i.className); const o=i.click.bind(i); i.click=()=>{window.__clicks.push('file:'+(i.id||i.className));};});
   return out;
 });
 await p.evaluate(()=>{document.querySelector('#btn-attach').click();});
 await p.evaluate(()=>{document.querySelector('#btn-img').click();});
 await p.evaluate(()=>{document.querySelector('#btn-mic').click();});
 await sleep(400);
 const clicks=await p.evaluate(()=>window.__clicks);
 const rec=await p.evaluate(()=>document.querySelector('#btn-mic').className);
 await p.evaluate(()=>{const m=document.querySelector('#msgs');m.scrollTop=m.scrollHeight;m.dispatchEvent(new Event('scroll'));});
 await sleep(400);
 await p.screenshot({path:`/tmp/final/abtn-${theme}.png`});
 console.log(theme, JSON.stringify({fileInputs:res.inputs, clicks, micClass:rec}));
 await p.close();
}
await b.close();
})();
