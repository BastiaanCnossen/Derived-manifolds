// Generate a separate master and isolated auxiliary files from the seminar sources.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
process.chdir(path.join(import.meta.dirname,'..'));
const read = f=>fs.readFileSync(f,'utf8').replaceAll('\r','');
const out = 'web/build/';
fs.mkdirSync(out+'chapters',{recursive:true});
const save=(f,c)=>fs.writeFileSync(out+f,c);
const source = read('main.tex');
const part=(left,right)=>{const a=source.indexOf(left),b=source.indexOf(right,a+1);assert(a>=0&&b>a);return source.slice(a,b)};
save('book.cls',read('book.cls'));
save('Bibliography.bib',read('Bibliography.bib'));
save('preamble.tex',read('preamble.tex').replace('Derived manifolds: MIGOS seminar notes','Derived manifolds | Animarium | AI-generated mathematics'));
const chapters=[];
for(const [,file] of source.matchAll(/\\include\{(chapters\/\w+)\}/g)){
 const c=read(file+'.tex').replace(/\\emph\{This chapter and \\Cref\{[^}]+\}\s+accompany Talk~4\.\}\s*/,'')
  .replaceAll('of the seminar','of these notes');
 assert(!/of the seminar|Talk~|MIGOS/.test(c));
 save(file+'.tex',c);chapters.push(c);
}
assert.equal(chapters.length,15);
const front=read('web/title.tex');
const master=part('\\documentclass','\\title{')+front+'\n'+part('\\begin{KeepFromToc}','\\chapter*{The program}')+
 source.slice(source.indexOf('\\chapter*{Conventions}'));
save('derived-manifolds.tex',master);
const figs=[];
for(const c of chapters)for(const m of c.matchAll(/\\begin\{(tikzcd|tikzpicture)\}[\s\S]*?\\end\{\1\}/g)){
 const pic=m[0].replace('\\Cref{chap:Elliptic_Representability_Smooth_Derived_Bridge,chap:Elliptic_Representability_Derived_Charts}','Chapters 11 and 12')
   .replace('\\Cref{chap:Coherence_Descent_Local_Representability}','Chapter 9');
 figs.push(m[1]==='tikzcd'?'$\\displaystyle '+pic+'$':pic);
}
save('figures.tex',String.raw`\documentclass{book}
\input{preamble}
\begin{document}
\pagestyle{empty}
\setlength{\parindent}{0pt}
`+figs.join('\n\\par\\clearpage\n')+'\n\\end{document}\n');
console.log(chapters.length,'chapters,',figs.length,'figures and diagrams');
