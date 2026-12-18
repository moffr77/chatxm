const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S='/tmp/dark'; fs.mkdirSync(S,{recursive:true});
const BRIDGE=`window.ChatXmNative={platform:()=>'android',copy:()=>{},share:()=>{},speak:()=>{},speakQueued:()=>{},stopSpeak:()=>{},setRate:()=>{},ttsStatus:()=>'ar',listen:()=>{},saveFile:()=>{},saveImage:()=>{},shareImage:()=>{},openTtsSettings:()=>{},openVoiceSettings:()=>{}};`;
const MOCK=`(function(){var of=window.fetch;window.fetch=function(u,o){var s=String(u);if(s.indexOf('/v1/chat/completions')<0)return of(u,o);
 return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'## عنوان\\nالقراءة بتوسّع المخ وبتقلل التوتر، وبتفرق في الكلام والكتابة.\\n- نقطة أولى\\n- نقطة تانية\\n- نقطة تالتة'}}]}),{status:200,headers:{'content-type':'application/json'}}));};})();`;
const MEASURE=`(function(){
  function parse(c){var m=String(c).match(/[\\d.]+/g);if(!m)return[0,0,0,1];return[+m[0],+m[1],+m[2],m.length>3?+m[3]:1];}
  function over(fg,bg){var a=fg[3];return [fg[0]*a+bg[0]*(1-a),fg[1]*a+bg[1]*(1-a),fg[2]*a+bg[2]*(1-a),1];}
  function effBg(el){
    var stack=[]; var p=el;
    while(p && p!==document.documentElement){ stack.push(parse(getComputedStyle(p).backgroundColor)); p=p.parentElement; }
    stack.push(parse(getComputedStyle(document.documentElement).backgroundColor));
    stack.push([255,255,255,1]);
    var out=stack[stack.length-1];
    for(var i=stack.length-2;i>=0;i--){ out=over(stack[i],out); }
    return out;
  }
  function lum(c){var p=c.slice(0,3).map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)});return 0.2126*p[0]+0.7152*p[1]+0.0722*p[2];}
  function ratio(a,b){var l1=lum(a),l2=lum(b);var hi=Math.max(l1,l2),lo=Math.min(l1,l2);return Math.round(((hi+0.05)/(lo+0.05))*100)/100;}
  var out={};
  function probe(name,sel){
    var el=document.querySelector(sel); if(!el){out[name]=null;return;}
    var cs=getComputedStyle(el);
    var bg=effBg(el);
    var fg=over(parse(cs.color),bg);
    out[name]={bg:'rgb('+bg.slice(0,3).map(Math.round).join(',')+')',fg:'rgb('+fg.slice(0,3).map(Math.round).join(',')+')',lum:Math.round(lum(bg)*1000)/1000,contrast:ratio(fg,bg)};
  }
  probe('body','body');
  probe('bubbleAI','.msg.ai .bubble');
  probe('bubbleMe','.msg.me .bubble');
  probe('composer','#input');
  probe('sheet','#sheet');
  probe('sheetTitle','.sheet-view.on .sheet-head h2');
  probe('item','.sheet-view.on .item');
  probe('search','.sheet-view.on .sheet-search');
  out.theme=document.documentElement.getAttribute('data-theme');
  var on=document.querySelector('.sheet-view.on');
  out.sheetView=on&&on.dataset?on.dataset.view:'';
  return out;
})();`;
(async()=>{
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--allow-file-access-from-files','--lang=ar-EG']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(BRIDGE); await p.evaluateOnNewDocument(MOCK);
await p.goto('file:///tmp/chatxm/assets/www/index.html',{waitUntil:'load'}); await sleep(900);
await p.evaluate(()=>{localStorage.clear();localStorage.setItem('xm.settings',JSON.stringify({theme:'dark'}));});
await p.reload({waitUntil:'load'}); await sleep(1400);
const rows=[];
await p.screenshot({path:S+'/01-chat-empty-dark.png'}); rows.push({screen:'chat empty',...(await p.evaluate(MEASURE))});
await p.evaluate(()=>window.__xm.send('اعطني فوائد القراءة'));
for(let i=0;i<30;i++){ await sleep(300); const d=await p.evaluate(()=>document.querySelector('#btn-send').disabled); if(!d) break; }
await sleep(500); await p.screenshot({path:S+'/02-chat-msgs-dark.png'}); rows.push({screen:'chat with msgs',...(await p.evaluate(MEASURE))});
const views=await p.evaluate(()=>[...document.querySelectorAll('.sheet-view')].map(v=>v.dataset.view));
for(const v of views){
  await p.evaluate(v=>window.__xm.openSheet(v),v); await sleep(450);
  await p.screenshot({path:S+'/sheet-'+v+'-dark.png'});
  rows.push({screen:'sheet:'+v,...(await p.evaluate(MEASURE))});
  await p.evaluate(()=>window.__xm.closeSheets()); await sleep(200);
}
// landscape
await p.setViewport({width:800,height:360,deviceScaleFactor:2,isMobile:true,hasTouch:true}); await sleep(400);
await p.screenshot({path:S+'/03-landscape-dark.png'}); rows.push({screen:'landscape chat',...(await p.evaluate(MEASURE))});
await p.evaluate(()=>window.__xm.openSheet('settings')); await sleep(400);
await p.screenshot({path:S+'/04-landscape-settings-dark.png'}); rows.push({screen:'landscape settings',...(await p.evaluate(MEASURE))});
const flat=rows.map(r=>({screen:r.screen,theme:r.theme,bodyBg:r.body&&r.body.bg,bodyLum:r.body&&r.body.lum,bodyC:r.body&&r.body.contrast,aiBg:r.bubbleAI&&r.bubbleAI.bg,aiLum:r.bubbleAI&&r.bubbleAI.lum,aiC:r.bubbleAI&&r.bubbleAI.contrast,meC:r.bubbleMe&&r.bubbleMe.contrast,inputC:r.composer&&r.composer.contrast,titleC:r.sheetTitle&&r.sheetTitle.contrast,itemC:r.item&&r.item.contrast,searchC:r.search&&r.search.contrast}));
console.log(JSON.stringify(flat,null,1));
await b.close();
})();
