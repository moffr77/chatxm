const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--disable-web-security']});
// english pdf
{const p=await b.newPage();await p.setContent('<html><body style="font-family:sans-serif"><h1>Quarterly report</h1><p>Sales grew 12% in the last quarter.</p><p>Next steps: hire two engineers.</p></body></html>');await p.pdf({path:'/tmp/files/en.pdf',format:'A4'});await p.close();}
const p=await b.newPage();
await p.setViewport({width:412,height:915,deviceScaleFactor:2});
await p.evaluateOnNewDocument(BRIDGE);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'});
await sleep(1600);
const res=await p.evaluate(async()=>{
  async function read(path,name){
    const r=await fetch('file://'+path); const buf=await r.arrayBuffer();
    const f=new File([buf],name,{type:'application/pdf'});
    return await window.__xm.extractText(f);
  }
  const ar=await read('/tmp/files/test.pdf','test.pdf');
  const en=await read('/tmp/files/en.pdf','en.pdf');
  return {ar:ar.text,en:en.text};
});
console.log(JSON.stringify(res,null,1));
await b.close();})();
