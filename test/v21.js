const puppeteer=require('puppeteer-core'); const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/shots21'; fs.mkdirSync(S,{recursive:true});
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--force-device-scale-factor=2','--hide-scrollbars','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:412,height:915,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.evaluateOnNewDocument(()=>{window.__calls=[];window.ChatXmNative={ttsStatus:()=>'no_ar',speak:()=>{},copy:()=>{},share:()=>{},shareImage:()=>{},saveImage:()=>{},openTtsSettings:()=>{window.__calls.push('openTts')},openVoiceSettings:()=>{},listen:()=>{}};});
await p.goto('file://'+process.env.HOME+'/chatxm/assets/www/index.html',{waitUntil:'domcontentloaded'});
await sleep(150);
await p.screenshot({path:S+'/01-splash.png'});
await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:5000});
await sleep(400);
// long chat then trigger the action toast, check placement + hero hidden
await p.evaluate(()=>{
  const msgs=[]; for(let i=0;i<6;i++){msgs.push({r:'user',c:'سؤال رقم '+(i+1)+' عن التطبيق',t:Date.now()-90000+i*1000});msgs.push({r:'ai',c:'رد تجريبي رقم '+(i+1)+' فيه شوية كلام عشان المحادثة تبقى طويلة ونشوف مكان التنبيه.',t:Date.now()-89000+i*1000});}
  localStorage.setItem('xm.chats',JSON.stringify([{id:'c1',title:'محادثة طويلة',ts:Date.now(),msgs:msgs}]));
  localStorage.setItem('xm.settings',JSON.stringify({theme:'dark'}));
});
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>document.querySelector('#scr-chat').classList.contains('active'),{timeout:5000});
await sleep(700);
await p.evaluate(()=>window.__xm.speak('أهلا بيك'));
await sleep(250); await p.screenshot({path:S+'/02-toast-act-dark.png'});
const box=await p.evaluate(()=>{const t=document.querySelector('#toast');const r=t.getBoundingClientRect();return {top:Math.round(r.top),bottom:Math.round(r.bottom),w:Math.round(r.width),vh:window.innerHeight};});
await p.evaluate(()=>{document.documentElement.setAttribute('data-theme','light');window.__xm.setSettings({theme:'light'});});
await sleep(300);
await p.evaluate(()=>window.__xm.speak('أهلا بيك'));
await sleep(250); await p.screenshot({path:S+'/03-toast-act-light.png'});
await p.evaluate(()=>{document.documentElement.setAttribute('data-theme','dark');window.__xm.setSettings({theme:'dark'});});
// new chat: hero + first message -> hero must hide
await p.click('#btn-newchat'); await sleep(500);
await p.evaluate(()=>{document.querySelector('#input').value='مرحبا'; window.__xm.send('مرحبا');});
await sleep(900);
await p.screenshot({path:S+'/04-hero-with-msg.png'});
const heroHidden=await p.evaluate(()=>{const e=document.querySelector('#chat-empty');return e?e.classList.contains('hide'):'no-el';});
console.log(JSON.stringify({box,heroHidden,errs},null,1));
await b.close();})();
