// Check the installed edition in a disposable browser with an isolated consent setting.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {launchBrowser,waitFor} from '../../../Animarium/publication/reader-shell-v1/browser-harness.mjs';
import {server} from '../../../Animarium/publication/serve-local.mjs';
const {Routes}=JSON.parse(fs.readFileSync(new URL('../../../Animarium/publication/locks/derived-manifolds.json',import.meta.url)));
const base='/derived-manifolds/';
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await launchBrowser(origin+'/');
 const {send,evaluate,errors}=browser;
 const until=(expression,label)=>waitFor(()=>evaluate(expression),label,30000);
 const go=async(url,to=url)=>{
   await send('Page.navigate',{url:origin+url});
   await until('location.href==='+JSON.stringify(origin+to)+' && document.readyState==="complete"',url);
 };
 const size=width=>send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
 const capture=async name=>fs.writeFileSync(new URL('build/'+name+'.png',import.meta.url),(await send('Page.captureScreenshot',{format:'png'})).data,'base64');
 const gate=()=>until('document.querySelector("#ai-consent")?.open && !document.querySelector("h1,iframe,article")','consent before content');
 const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
 await size(1366);
 await until('document.querySelector("#ai-collection")?.hidden','hidden collection');
 const first=base+'entry/def-transverse-maps/';
 await go('/tag/B000/',first);
 await gate();
 await click('[data-ai-cancel]');
 await until('location.pathname==="/" && document.querySelector("#ai-collection")?.hidden','cancel');
 await go('/derived-manifolds.pdf/',base+'pdf/');
 await gate();
 await go(base+'pdf/#page=7');
 await gate();
 await click('[data-ai-continue]');
 await until('document.querySelector("#download").href.startsWith("blob:") && document.querySelector("iframe")?.src===document.querySelector("#download").href+"#page=7"','PDF page and download');
 await go('/');
 assert.deepEqual(await evaluate('Array.from(document.querySelectorAll("#ai-collection:not([hidden]) h3 a"),a=>a.pathname)'),['/further-topics-in-higher-algebra/',base]);
 await go('/further-topics-in-higher-algebra/');
 await until('document.querySelectorAll(".collection-item h2 a").length===4','collection');
 await go(base);
 await until('document.querySelector("article .guide") && !document.querySelector("article[aria-busy]")','guide');
 await capture('desktop');
 await size(390);
 await go('/tag/B000/',first);
 await until('!!document.querySelector("article .entry-text") && !document.querySelector("article[aria-busy]")','first entry');
 await click('article a[href*="/section/"]');
 await until('location.pathname.includes("/section/") && document.querySelector("article mjx-container") && !document.querySelector("article[aria-busy]")','context');
 await capture('mobile');
 console.log('Consent, cancel, PDF page, download, homepage, collection, tag and context passed.');
 // Reuse a loaded MathJax instance. Expand proofs as well, including all diagrams.
 async function checkPages(paths){
   const failures=[], images=new Set();
   const article=document.querySelector('article.notes-page');
   for(const path of paths){
     const html=await (await fetch(path)).text();
     const page=new DOMParser().parseFromString(html,'text/html').querySelector('#ai-reading').content;
     MathJax.typesetClear([article]);
     article.replaceChildren(...document.importNode(page.querySelector('article'),true).childNodes);
     document.querySelector('h1').textContent=page.querySelector('h1').textContent;
     for(const el of article.querySelectorAll('details'))el.open=true;
     await MathJax.typesetPromise([article]);
     await document.fonts.ready;
     await Promise.all([...article.querySelectorAll('img')].map(async el=>{
       try{await el.decode();images.add(el.src)}catch{failures.push([path,el.src])}
     }));
     if(article.querySelector('ol .formula') && !article.querySelector('ol .formula mjx-container'))failures.push([path,'unrendered list formula']);
     const bad=article.querySelector('mjx-merror,[data-mjx-error],mjx-mtext[style*="color: red"],[mathcolor="red"]');
     if(bad)failures.push([path,bad.outerHTML.slice(0,200)]);
     const raw=article.textContent.match(/@@\w+|\\[([]|\\[a-zA-Z]{2,}/);
     if(raw)failures.push([path,'unconverted '+raw[0]]);
     if(document.documentElement.scrollWidth>innerWidth+1)failures.push([path,'width '+document.documentElement.scrollWidth]);
   }
   return {failures,images:[...images]};
 }
 const lists=process.argv.includes('--lists');
 const pages=Routes.filter(r=>r.Status==='live' && r.Path!==base+'pdf/').map(r=>r.Path)
   .filter(path=>!lists || /\/(section\/(2-1|3-1)|entry\/(def-cinfty-ring-operations|prop-cinfty-coproduct-formulas))\/$/.test(path));
 if(lists)assert.equal(pages.length,4);
 const diagrams=new Set(),problems=[];
 for(let i=0;i<pages.length;i+=2){
   if(i%24===0){
     console.log('Checking pages from',i+1,pages[i]);
     await go(first+'?batch='+i);
     await until('document.querySelector("article mjx-container") && !document.querySelector("article[aria-busy]")','MathJax for batch '+i);
   }
   const result=await evaluate('('+checkPages.toString()+')('+JSON.stringify(pages.slice(i,i+2))+')');
   for(const img of result.images)diagrams.add(img);
   problems.push(...result.failures);
   if(result.failures.length)console.log(result.failures.slice(0,2));
 }
 console.log(pages.length,'reading pages,',diagrams.size,'images,',problems.length,'issues.');
 await go('/');
 await click('#ai-collection [data-ai-withdraw]');
 await until('document.querySelector("#ai-collection").hidden','withdraw');
 await go(base);
 await gate();
 assert.deepEqual(errors,[]);
 if(!lists)assert.equal(diagrams.size,88);
 assert.equal(problems.length,0);
 console.log('Browser checks passed.');
} finally {
 await browser?.close();
 server.closeAllConnections();
 server.close();
}