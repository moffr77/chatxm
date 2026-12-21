const puppeteer=require('puppeteer-core');
const fs=require('fs');
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage();
const html=fs.readFileSync('/downloads/chat-print.html','utf8');
await p.setContent(html,{waitUntil:'load'});
await p.pdf({path:'/downloads/chat-print.pdf', format:'A4', printBackground:true, margin:{top:'16mm',bottom:'16mm',left:'14mm',right:'14mm'}});
console.log('pdf ok', fs.statSync('/downloads/chat-print.pdf').size);
await b.close();
})();
