// Read the standalone master and its compiled counters. Keep URLs independent of the PDF page numbers.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';
import {parseBbl,alphabeticLabel,citationName,renderReferenceHtml} from '../../../Animarium/publication/latex-web-v1/bibliography.mjs';
import {installReaderShell} from '../../../Animarium/publication/reader-shell-v1/install.mjs';
process.chdir(import.meta.dirname);
const site='../../../Animarium',work='derived-manifolds',base='/'+work+'/',out='build/site';
const read=f=>fs.readFileSync(f,'utf8').replaceAll('\r','');
function save(file,data){
 const target=path.resolve(out,file);
 assert(target.startsWith(path.resolve(out)+path.sep));
 fs.mkdirSync(path.dirname(target),{recursive:true});
 fs.writeFileSync(target,typeof data==='string'?data:JSON.stringify(data,null,2)+'\n');
}
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const clean=s=>s.replace(/%.*/g,'').replace(/^\s*\\(?:edef|setcounter|renewcommand|addtocounter|let|Needspace).*$/gm,'')
 .replaceAll('\\v{C}','Č').replaceAll('\\v{c}','č').replaceAll('\\"o','ö').replaceAll('\\"u','ü').replaceAll("\\'e",'é')
 .replaceAll('\\texorpdfstring{$\\Cinfty$}{C-infinity}','C∞').replaceAll('$\\Cinfty$','C∞').replaceAll('$\\infty$','∞');
const book=read('build/derived-manifolds.tex');
const bib=parseBbl(read('build/derived-manifolds.bbl'));
const tags=new Map(JSON.parse(read(site+'/publication/entry-tags.json')).Tags.map(([k,v])=>[v,k]));
const refs=new Map(),chapters=[],pages=[],entries=[],pics=[];
const labels=/\\label(?:\[[^\]]+\])?\{([^}]+)\}/g;
function group(s,i,open='{',close='}'){
 while(/\s/.test(s[i]))i++;
 assert(s[i]===open,s.slice(i,i+100));
 let n=1;
 for(let j=i+1;j<s.length;j++){
  if(s[j]==='\\'){j++;continue}
  if(s[j]===open)n++;
  if(s[j]===close&&!--n)return [s.slice(i+1,j),j+1];
 }
 throw Error('Unclosed '+s.slice(i,i+80));
}
function optional(s){
 const i=s.search(/\S/); if(s[i]!=='[')return ['',s];
 const [title,end]=group(s,i,'[',']');return [title,s.slice(end)];
}
const anchors=s=>[...s.matchAll(labels)].map(m=>m[1]);
const plain=s=>s.replace(/\\cite[t]?(?:\[[^\]]*\])?\{[^}]+\}/g,'').replace(/[{}]/g,'').replace(/\s+/g,' ').replace(/,?\s*$/,'').trim();
const blockTypes='theorem|proposition|lemma|example|exercise|definition|remark|observation|question|warning|fact|construction|convention|notation|corollary';
const blockRE=new RegExp('\\\\begin\\{('+blockTypes+')\\}([\\s\\S]*?)\\\\end\\{\\1\\}', 'g');
// Hyperref gives each numbered result its own destination, even without a label.
// PDF viewers use physical pages, whereas LaTeX restarts numbering after the guide.
const destText=execFileSync('pdfinfo',['-dests','build/derived-manifolds.pdf'],{encoding:'utf8'});
const destinations=new Map([...destText.matchAll(/^\s*(\d+)\s+\[.*?\]\s+"([^"]+)"/gm)].map(([,p,id])=>[id,+p]));
function pageOf(id){
 const p=destinations.get(id);
 assert(p,'Missing PDF destination '+id);
 return p;
}
function firstPage(prefix){
 const matches=[...destinations].filter(([id])=>id.startsWith(prefix));
 assert(matches.length,'Missing '+prefix);
 return Math.min(...matches.map(([,p])=>p));
}
const counters={};
for(const [,file] of book.matchAll(/\\include\{([^}]+)\}/g)){
 const aux=read('build/'+file+'.aux');
 const marks=[...aux.matchAll(/\\@writefile\{toc\}\{\\contentsline \{(chapter|section|subsection)\}\{\\(?:chapter)?numberline \{([^}]*)\}.*\}\{(\d+)\}\{((?:chapter|section|subsection)\.[^}]+)\}/g)];
 const tex=clean(read('build/'+file+'.tex').replace(/\\begin\{(tikzcd|tikzpicture)\}[\s\S]*?\\end\{\1\}/g,x=>'@@pic'+pics.push(x)+'@@'));
 const heads=[...tex.matchAll(/\\(chapter|section)(\*?)\{/g)];
 const numbers=new Map([...aux.matchAll(/\\newlabel\{([^}]+)\}\{\{([^}]*)\}\{(\d+)\}/g)].map(([,id,num,p])=>[id,{num,p:+p}]));
 let chapter;
 for(const [i,h] of heads.entries()){
  const [title,end]=group(tex,h.index+h[0].length-1);
  const raw=tex.slice(end,heads[i+1]?.index).trim();
  const kind=h[1],star=h[2];
  const mark=star?null:marks.shift();
  if(!star)assert.equal(mark?.[1],kind,file+' '+title);
  const num=mark?.[2]||'',p=star?firstPage('section*.'):pageOf(mark[4]);
  const route=kind==='chapter'?'chapter/'+num+'/':'section/'+(num?num.replace('.','-'):slug(title))+'/';
  const page={kind,num,title:plain(title),raw,p,route,ids:anchors(raw),entries:[],subs:[]};
  if(kind==='chapter'){chapter=page;chapter.sections=[];chapters.push(page)}
  else{chapter.sections.push(page);page.chapter=chapter}
  pages.push(page);
  for(const id of page.ids){
   const info=numbers.get(id);
   assert(info&&!refs.has(id),id);
   const type=aux.match(new RegExp('newlabel\\{'+id+'@cref\\}\\{\\{\\[([^\\]]+)'))?.[1];
   assert(type,id);refs.set(id,{...info,type,page});
  }
  for(const m of raw.matchAll(/\\subsection\{/g)){
   const sub=marks.shift();assert.equal(sub[1],'subsection');
   page.subs.push({num:sub[2],title:group(raw,m.index+m[0].length-1)[0]});
  }
  const ch=parseInt(chapter.num);
  for(const m of raw.matchAll(blockRE)){
   const [heading,body]=optional(m[2]);
   const id=anchors(body).find(k=>refs.get(k).type===m[1]);
   const num=ch+'.'+(counters[ch]=(counters[ch]||0)+1);
   if(id)assert.equal(refs.get(id).num,num,id);
   const key=id||m[1]+'-'+ch+'-'+(plain(heading)||'stacky-submersions');
   const route='entry/'+slug(key)+'/';
   const e={kind:'entry',num,title:cap(m[1])+' '+num,heading,body,id:id||slug(key),route,page,p:pageOf(m[1]+'.'+num.replace(/^4\./,chapter.num==='4b'?'4b.':'4.')),tag:tags.get(base+route)};
   entries.push(e);page.entries.push(e);
  }
 }
 assert(!marks.length,file);
 for(const id of numbers.keys())assert(refs.has(id),'Unmapped '+id);
}
assert.equal(pics.length,88);
assert.equal(entries.length,368);
const pdfPages=Number(read('build/derived-manifolds.aux').match(/\\@abspage@last\{(\d+)\}/)?.[1]);
assert(Number.isSafeInteger(pdfPages)&&pdfPages>0,'Missing final page count. Run latexmk first.');
assert.equal(Number(execFileSync('pdfinfo',['build/derived-manifolds.pdf'],{encoding:'utf8'}).match(/^Pages:\s+(\d+)/m)?.[1]),pdfPages);
function bookmark(title){
 const toc=read('build/derived-manifolds.toc').split('\n').find(line=>line.includes('{chapter}{'+title+'}'));
 return toc?.match(/\{(chapter\*\.\d+)\}/)?.[1];
}
const resources=[{route:'',kind:'work',title:'Derived manifolds',p:1},{route:'conventions/',title:'Conventions',p:pageOf(bookmark('Conventions'))},{route:'references/',title:'Bibliography',p:firstPage('cite.')},{route:'pdf/',title:'PDF'}];
const [home,conventions,bibliography,viewer]=resources;
const link=(page,id='')=>base+page.route+(id?'#'+id:'');
const file=p=>p.route+'index.html';
const routeList=[...resources,...pages,...entries];
assert.equal(new Set(routeList.map(file)).size,routeList.length);
function meta(){
 save('_meta/public-contract.json',{SchemaVersion:1,WorkId:work,CanonicalBase:'https://animarium.org'+base,AIGenerated:true,
 Routes:routeList.map(p=>({Path:'/'+p.route,Kind:p.kind||'resource',Fragments:(p.ids||[p.id].filter(Boolean)).map(Id=>({Id,Kind:'latex-label'}))}))});
 save('_meta/reading-navigation.json',{chapters:chapters.map(c=>({page:file(c),title:c.title,sections:c.sections.map(s=>({page:file(s),title:s.title}))})),entries:entries.map(e=>({page:file(e),title:e.title}))});
}
console.log(chapters.length,'chapters,',pages.length-chapters.length,'sections,',entries.length,'entries,',refs.size,'labels');
if(process.argv.includes('--inventory')){meta();process.exit(0)}

// Inline commands, with math kept intact for the shared MathJax runtime.
function ref(id,display){
 const item=refs.get(id);assert(item,'Missing '+id);
 return `<a href="${link(item.page,id)}">${display||item.num}</a>`;
}
function cross(ids,range=false){
 const all=ids.split(',').map(s=>s.trim());
 const types=all.map(k=>refs.get(k)?.type);
 if(new Set(types).size>1)return all.map(k=>cross(k)).join(' and ');
 const label=cap(types[0])+(all.length>1?'s':'');
 return label+' '+all.map(k=>ref(k)).join(range?'–':' and ');
}
const math=s=>esc(s.trim().replace(/\\(?:toprule|midrule|bottomrule)\b/g,'\\hline').replace(/\\begin\{align\*\}/g,'\\begin{aligned}').replace(/\\end\{align\*\}/g,'\\end{aligned}'));
function inline(s){
 s=s.replaceAll('\\"a','ä');
 let html='';
 const cmd=/\$[^$]*\$|\\(?:cite[t]?|nocite|Cref(?:range)?|eqref|ref|href|emph|footnote|S)\b|\\./g;
 const text=x=>esc(x.replaceAll('~',' ').replaceAll('---','—').replaceAll('--','–').replaceAll('``','“').replaceAll("''",'”').replaceAll("'",'’').replace(/[{}]/g,''));
 let last=0;
 for(let m;(m=cmd.exec(s));){
  html+=text(s.slice(last,m.index));
  const k=m[0];let cursor=cmd.lastIndex;
  function take(a,b){const [arg,end]=group(s,cursor,a,b);cursor=end;return arg}
  if(k.startsWith('$'))html+='\\('+math(k.slice(1,-1))+'\\)';
  else if(k==='\\S')html+='§';
  else if(k==='\\ ')html+=' ';
  else if(k==='\\,')html+=' ';
  else if(k==='\\emph')html+='<em>'+inline(take())+'</em>';
  else if(k==='\\footnote')html+=' <small>('+inline(take())+')</small>';
  else if(k==='\\Cref')html+=cross(take());
  else if(k==='\\Crefrange')html+=cross(take()+','+take(),true);
  else if(k==='\\ref')html+=ref(take());
  else if(k==='\\eqref')html+='('+ref(take())+')';
  else if(k==='\\href')html+='<a href="'+esc(take())+'">'+inline(take())+'</a>';
  else if(k==='\\nocite')take();
  else if(k==='\\cite'||k==='\\citet'){
   const where=s[cursor]==='['?take('[',']'):'';
   const key=take(),e=bib.get(key);assert(e,key);
   if(k==='\\citet')html+=esc(citationName(e))+' ';
   html+=`<a class="citation" href="${link(bibliography,key)}">[${esc(alphabeticLabel(e))}${where?', '+inline(where):''}]</a>`;
  }else throw Error('Unsupported '+k+' in '+s.slice(Math.max(0,m.index-30),m.index+100));
  last=cmd.lastIndex=cursor;
 }
 return html+text(s.slice(last));
}
function diagram(n){
 const src=pics[n-1];
 const alt=src.includes('\\Cref{chap:Elliptic_Representability')?'Reduction to vector bundles, construction of local charts and descent to the solution stack.':src.startsWith('\\begin{tikzcd}')?src.replace(/\\(?:begin|end)\{tikzcd\}(\[.*?\])?/g,'').trim().replace(/\s+/g,' '):({45:'Two open intervals in the line with two origins, each containing one origin.',54:'The parameter line meets the two origins at 0 and 1, giving two overlapping open subsets.',59:'Two slopes give different intervals of definition along the noncompact domain.'})[n]||'See the caption below.';
 return `<img class="diagram-image" src="${base}_assets/figure-${n}.svg" alt="${esc(alt.replace(/\\Cref\{[^}]+\}/g,"chapter references"))}">`;
}
const img=/@@pic(\d+)@@/g;
const marker=id=>`<span id="${id}" class="anchor"></span>`;
function prose(raw,page){
 const blocks=[];
 const block=h=>'\n\n@@block'+(blocks.push(h)-1)+'@@\n\n';
 function display(tex){
  const [id]=anchors(tex),body=tex.replace(labels,'');
  const pictures=[...body.matchAll(img)];
  const eq=id?`<span class="eqno">(${refs.get(id).num})</span>`:'';
  if(pictures.length)assert(!body.replace(img,'').replace(/\\qquad|\s/g,''),body);
  const formula=pictures.length?pictures.map(m=>diagram(m[1])).join(' '):'\\['+math(body)+'\\]';
  return block(`<div class="formula"${id?' id="'+id+'"':''}>${formula}${eq}</div>`);
 }
 // Process each list item before creating placeholders for the enclosing prose.
 const s=raw.replace(/\\begin\{enumerate\}([\s\S]*?)\\end\{enumerate\}/g,(_,x)=>block('<ol>'+x.split('\\item').slice(1).map(t=>'<li>'+prose(t,page)+'</li>').join('')+'</ol>'))
  .replace(/\\begin\{figure\}(?:\[[^\]]*\])?([\s\S]*?)\\end\{figure\}/g,(_,x)=>{
   const [id]=anchors(x),caption=group(x,x.indexOf('\\caption{')+8)[0];
   const images=[...x.matchAll(img)].map(m=>diagram(m[1])).join('');
   assert(images,id);
   return block(`<figure id="${id}"><div class="formula">${images}</div><figcaption>Figure ${refs.get(id).num}. ${inline(caption)}</figcaption></figure>`);
  }).replace(/\\begin\{center\}([\s\S]*?)\\end\{center\}/g,(_,x)=>display(x))
  .replace(/\\begin\{equation\}([\s\S]*?)\\end\{equation\}/g,(_,x)=>display(x))
  .replace(/\\begin\{align\*\}[\s\S]*?\\end\{align\*\}/g,x=>display(x))
  .replace(/\\\[([\s\S]*?)\\\]/g,(_,x)=>display(x))
  .replace(/\\subsection\{([^}]+)\}/g,(_,x)=>{
   const sub=page.subs.find(s=>s.title===x);assert(sub,x);
   return block(`<h2 id="sub-${sub.num}">${sub.num}   ${inline(x)}</h2>`);
  }).replace(labels,(_,id)=>block(marker(id)));
 assert(!s.includes('@@pic'),s.slice(0,200));
 return s.trim().split(/\n\s*\n/).map(x=>{
  const m=x.trim().match(/^@@block(\d+)@@$/);
  if(m)assert(m[1] in blocks,'Unresolved display on '+page.route);
  return m?blocks[m[1]]:x.trim()?'<p>'+inline(x.trim())+'</p>':'';
 }).join('\n');
}
function chapterText(page){
 let j=0,previous=null,html='',last=0;
 const env=new RegExp('\\\\begin\\{('+blockTypes+'|proof)\\}([\\s\\S]*?)\\\\end\\{\\1\\}', 'g');
 for(const m of page.raw.matchAll(env)){
  const between=page.raw.slice(last,m.index);
  html+=prose(between,page);
  last=m.index+m[0].length;
  if(m[1]==='proof'){
   const [head,body]=optional(m[2]);
   const owner=head.match(/\\Cref\{([^},]+)/)?.[1];
   const target=owner?entries.find(e=>e.id===owner):(!between.trim()?previous:null);
   const id=target?'proof-'+target.id+'-'+((target.proofs?.length||0)+1):'';
   const proof=`<details class="argument" ${id?'id="'+id+'"':''} open><summary>${inline(head||'Proof')}</summary>${prose(body,page)}<span>□</span></details>`;
   html+=proof;
   if(target){
     (target.proofs??=[]).push({page,id,head});
     page.ids.push(id);
     if(!owner)target.html+=proof;
   }
   continue;
  }
  const e=previous=page.entries[j++];
  assert(e.tag||process.argv.includes('--preview'),link(e));
  const heading=e.heading?' <span>('+inline(e.heading)+')</span>':'';
  const content=prose(e.body.replace(labels,(x,id)=>id===e.id?'':x),page);
  e.html=`<section class="entry-text" id="${e.id}">${heading?'<div class="result">'+inline(e.heading)+'</div>':''}${content}</section>`;
  const tag=e.tag?`<a class="tag" href="/tag/${e.tag}/">${e.tag}</a>`:'';
  html+=`<section class="entry-text" id="${e.id}"><div class="result"><a href="${link(e)}">${e.title}</a>${heading}${tag}</div>${content}</section>`;
 }
 assert.equal(j,page.entries.length);
 return html+prose(page.raw.slice(last),page);
}
for(const p of pages){
 p.html=chapterText(p);
 // Exclude array row spacing such as \\[3pt] from the display count.
 const expected=p.raw.match(/(?<!\\)\\\[|\\begin\{(?:center|equation|align\*|figure)\}/g)?.length||0;
 assert.equal(p.html.match(/<div class="formula"/g)?.length||0,expected,p.route+' lost a display');
}

// Front matter and navigation.
const conventionsSource=book.split('\\chapter*{Conventions}')[1].split('\\chapter*{A guide')[0].replace(/^\\addcontentsline.*$/gm,'');
conventions.html=prose(clean(conventionsSource),conventions);
bibliography.html=[...bib.values()].map(e=>`<p id="${e.key}"><strong>[${esc(alphabeticLabel(e))}]</strong> ${renderReferenceHtml(e)}</p>`).join('\n');
const guide=book.split('\\chapter*{A guide to the chapters}')[1].split('\\mainmatter')[0];
const rows=[...guide.matchAll(/\\ref\{(chap:[^}]+)\}\s*&\s*\\raggedright ([^&]+)&([^&]+)&([^&]+?)\\\\/g)];
assert.equal(rows.length,chapters.length);
const about='These notes grew out of the MIGOS seminar on derived manifolds at the University of Regensburg in the winter semester 2026/27, organized by Bastiaan Cnossen and Sil Linskens.';
home.html=`<p class="lead">${inline('If we impose $k$ smooth equations on an $n$-dimensional manifold, we generally expect the space of solutions to be a manifold of dimension $n-k$. The implicit function theorem tells us that this is indeed the case if the differentials of the equations are linearly independent at every solution.')}</p>
<p>${inline('One of the motivations for developing a theory of derived manifolds is to be able to do differential geometry on spaces of solutions even when this transversality assumption fails. For instance, the derived space of solutions still has a well-defined \\emph{virtual dimension}, which in the situation above is always $n-k$.')}</p>
<p>In these notes we give an introduction to derived differential geometry from a homotopy-theoretic perspective. Our main goal is to explain a theorem of Pelle Steffens which allows us to apply this theory to spaces of solutions of nonlinear elliptic differential equations. As an application, we study the moduli space of pseudo-holomorphic curves.</p>
<p>${about} Bastiaan Cnossen prepared this edition for Animarium using AI.</p>
<p><a href="${link(chapters[0])}">Start with Chapter 1 →</a>   <a href="${link(conventions)}">Conventions</a></p>
<h2 id="chapters">A guide to the chapters</h2>
<p>${inline(guide.slice(guide.indexOf('To follow'),guide.indexOf('\\medskip')).trim().replace('The table lists','The guide lists'))}</p>
${rows.map(([,id,summary,deps,later],i)=>{
 const c=chapters[i];assert.equal(refs.get(id).page,c);
 return `<section class="guide"><h3><a href="${link(c)}">${c.num}   ${esc(c.title)}</a></h3>
 <p>${inline(clean(summary))}</p><small>${deps.includes('ref')?'Uses '+inline(deps)+'   ·   ':''}For later   ${inline(later)}</small></section>`;
}).join('')}
<p><a href="${link(bibliography)}">Bibliography</a></p>`;
for(const c of chapters)c.html+=`<section class="available-sections"><h2 id="chapter-sections-heading">Sections</h2>
${c.sections.map(s=>`<p><a href="${link(s)}">${s.num}   ${esc(s.title)}</a></p>`).join('')}</section>`;
const sequence=[home,conventions,...pages,bibliography];
const label=p=>p.kind==='entry'?p.title:p.num?cap(p.kind)+' '+p.num:p.title;
function pager(p){
 const group=p.page?entries:sequence,i=group.indexOf(p),prev=group[i-1],next=group[i+1];
 return `<nav class="pager" aria-label="Reading order">${prev?`<a rel="prev" href="${link(prev)}">← ${esc(label(prev))}</a>`:''}
 <a href="${link(home,'chapters')}">All chapters</a>
 ${next?`<a rel="next" href="${link(next)}">${esc(label(next))} →</a>`:''}</nav>`;
}
function toc(p){
 const page=p.page||p, current=page.chapter||page;
 const item=(t,level='level2')=>`<a class="${level}" href="${link(t)}"${page===t?' aria-current="page"':''}><span>${t.num||''}</span>${esc(t.title)}</a>`;
 return `<aside><details id="contents" open><summary>Contents</summary>${item(conventions)}
 ${chapters.map(c=>item(c)+(current===c?c.sections.map(s=>item(s,'level3')).join(''):'')).join('')}
 ${item(bibliography)}</details></aside>`;
}
const macros={Cinfty:'C^\\infty',catop:'^{\\mathrm{op}}',iso:'\\xrightarrow{\\sim}',Cat:'\\mathrm{Cat}'};
for(const op of ['An','Hom','Spec','Sol','Sec','Fun'])macros[op]='\\operatorname{'+op+'}';
for(const op of ['R','N','Z'])macros[op]='\\mathbb{'+op+'}';
const mathConfig={loader:{paths:{fonts:base+'_assets/mathjax/fonts'}},tex:{macros},options:{enableMenu:false},chtml:{scale:0.98}};
const dialog=`<dialog id="ai-consent" aria-labelledby="ai-title" aria-describedby="ai-about ai-warning ai-scope">
<h2 id="ai-title">AI-generated mathematics</h2>
<p id="ai-about">You are opening <cite>Derived manifolds</cite>. AI wrote and reviewed these notes.</p>
<p id="ai-warning">The text may contain errors in statements, proofs and references. Check the arguments before relying on them.</p>
<p id="ai-scope">Your choice applies to AI-generated mathematics on Animarium in this browser. You can withdraw consent in Settings at any time. The Lean companion has its own setting.</p>
<div class="ai-consent-actions"><button autofocus data-ai-cancel>Cancel</button><button data-ai-continue data-continue>I understand, continue</button></div></dialog>
<noscript>Enable JavaScript to opt in to AI-generated mathematics. <a href="/">Return to Animarium</a></noscript>`;
const off='<button class="ai-withdraw" data-ai-withdraw>Withdraw consent for AI-generated mathematics</button>';
const badge='<span class="ai-badge">AI-generated</span>';
function render(p){
 const head=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI-generated mathematics · Animarium</title><meta name="robots" content="noindex,nofollow">
<link rel="canonical" href="https://animarium.org${link(p)}">
<link rel="stylesheet" href="/publication/reader-shell-v1/style.css"><link rel="stylesheet" href="/assets/footer.css">
<link rel="stylesheet" href="/publication/ai-reader-v1/style.css"><link rel="stylesheet" href="${base}_assets/edition.css">
<script defer src="/publication/ai-reader-v1/reader.js" data-mathjax="${base}_assets/mathjax/tex-chtml.js"></script>
<script>window.MathJax=${JSON.stringify(mathConfig)}</script></head>`;
 if(p===viewer)return head+`<body class="companion-page" data-pdf="${base}_assets/derived-manifolds.pdf" data-pdf-pages="${pdfPages}">${dialog}
 <div id="pdf-tools" hidden><a href="${base}">← Derived manifolds</a> ${badge} <a id="download" download="derived-manifolds.pdf">Download PDF</a>${off}</div>
 <p id="pdf-error" hidden>Could not load the PDF. <a href="${base}">Return to the notes</a></p></body></html>`;
 const page=p.page||p,chapter=page.chapter;
 const context=p.page?`<p><a href="${link(page,p.id)}">Read in context · ${esc(page.title)}</a></p>`:'';
 const proofs=(p.proofs||[]).filter(proof=>proof.head.includes('\\Cref')).map(proof=>`<p><a href="${link(proof.page,proof.id)}">See the argument in ${label(proof.page)} →</a></p>`).join('');
 const pdf=link(viewer)+'#page='+p.p;
 const trail=[p!==home?`<a href="${base}">Derived manifolds</a>`:'Animarium',chapter?`<a href="${link(chapter)}">Chapter ${chapter.num}</a>`:'',p.num?label(p):''].filter(Boolean).join('   /   ');
 return head+`<body class="work-page companion-page ai-work">${dialog}
 <template id="ai-reading" data-title="${esc(p.title)} · ${p===home?'':'Derived manifolds · '}Animarium">
 <header class="mast"><div class="topline"><a href="/#ai-collection">← Animarium</a><div class="tools"><a href="${pdf}">PDF ↗</a></div></div>
 <div class="eyebrow">${trail}</div><h1>${esc(p.title)}</h1>
 <div class="ai-notice" id="authorship">${badge} Written and revised with Codex. Check statements and proofs against the original sources.${p===home?'   <time data-edition-updated></time>':''}</div></header>
 <main class="reading">${toc(p)}<article class="notes-page companion-article">${context}${p.html}${proofs}${pager(p)}</article></main>
 <footer>${off}<a href="/ai-use.html">AI use</a><a href="/impressum.html">Impressum &amp; Datenschutz</a></footer>
 </template></body></html>`;
}
const docs=new Map();
for(const p of routeList){
 const html=render(p),ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,new Set(ids).size,link(p));
 assert(!/@@(block|pic)|\\(?:Cref|label|cite)\b|>undefined</.test(html),link(p));
 docs.set(link(p),{html,ids});
}
for(const [url,{html,ids}] of docs){
 for(const [,route,id] of html.matchAll(/href="(\/derived-manifolds\/[^"#]*)(?:#([^"]+))?"/g)){
  if(route===base+'_assets/edition.css')continue;
  const target=docs.get(route);assert(target&&(!id||(route===link(viewer)&&/^page=[1-9]\d*$/.test(id)&&Number(id.slice(5))<=pdfPages)||target.ids.includes(id)),url+' → '+route+'#'+id);
 }
 save(url.slice(base.length)+'index.html',html);
}
meta();
installReaderShell(out,'_assets');
fs.cpSync(site+'/publication/latex-web-v1/vendor/mathjax-4.1.3',out+'/_assets/mathjax',{recursive:true});
for(let i=1;i<=pics.length;i++)fs.copyFileSync('build/figure-'+String(i).padStart(2,'0')+'.svg',out+'/_assets/figure-'+i+'.svg');
fs.copyFileSync('build/derived-manifolds.pdf',out+'/_assets/derived-manifolds.pdf');
fs.copyFileSync('edition.css',out+'/_assets/edition.css');
console.log('Validated',docs.size,'pages and',bib.size,'references.');
