const {W,H,L,Fil,rang,croise,autour,hauts,tissu,aiguille}=require('./moteur.js');
const svg=(w,h,s,t)=>`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${t}">${s}</svg>`;
const D={};
const row=(xs,y,c={},o={})=>rang(xs.map((x,i)=>({x,y,c:c[i],...(o[i]||{})})),{g:24,d:24});
const X=[57,119,181,243];
let id=0;const clip=(poly,s)=>{const i='c'+(++id);return`<clipPath id="${i}"><path d="${poly}"/></clipPath><g clip-path="url(#${i})">${s}</g>`};
// ---- endroit, tricot vu de face
D.endFini=svg(300,196,tissu([row(X,204),row(X,156,{2:'t'}),row(X,108,{2:'b'}),row(X,60)]),'Une maille endroit dans le tricot, vue de face');
// ---- 2 m ens end, resultat
{const bas=row(X,204),r1=row(X,156,{1:'t',2:'t'},{1:{tx:146,w:80},2:{tx:154,w:80}});
 const x2=[57,150,243],r2=rang(x2.map((x,i)=>({x,y:108,c:i==1?'b':'n',w:i==1?66:W})),{g:24,d:24}),r3=rang([57,150,243].map(x=>({x,y:60})),{g:24,d:24});
 r1.ordre=[0,3,2,1]; // la maille de gauche passe devant celle de droite
 D.k2Fini=svg(300,196,tissu([bas,r1,r2,r3]),'Deux mailles réunies en une seule, penchée vers la droite')}
// ---- gestes
function geste({ms,fil,ad,titre,ordre}){ // ms : mailles sur l'aiguille gauche ; ad : aiguille droite
  const yA=92,bas=rang(ms.map(m=>({x:m.x,y:200})),{g:44,d:24}),h=rang(ms.map(m=>({y:152,h:1.6,...m})),{g:44,d:fil?0:24});h.ordre=ordre;
  const F=fil&&new Fil([h.at(h.b.length),...fil.p],()=>'b');
  const{x1,y1,x2,y2}=ad,Dr=aiguille(x1,y1,x2,y2),G=aiguille(-20,yA,252,yA);
  return svg(300,196,(F?F.trait():'')+Dr+h.trait()+bas.trait()+hauts(h)+G+hauts(h,5,8.07)
    +clip('M0 99.9H300V196H0z',Dr)+(F?F.trait(fil.dev):''),titre)}
const m3=[{x:36},{x:100},{x:205,w:80,c:'t'}];
const A1={x1:300,y1:235,x2:128,y2:22};
D.endPique=geste({ms:m3,ad:A1,titre:"L'aiguille droite entre dans la maille par devant, de gauche à droite"});
D.endFil=geste({ms:m3,ad:A1,fil:{p:[[264,134],[252,98],[224,66],[190,64],[160,72],[136,68],[128,52],[144,38],[180,35],[312,46]],dev:6},titre:"Le fil passe autour de l'aiguille droite"});
const m4=[{x:50},{x:130,tx:163,w:72,c:'t'},{x:200,tx:178,w:72,c:'t'}];
D.k2Pique=geste({ms:m4,ordre:[0,2,1],ad:{x1:312,y1:215,x2:90,y2:52},titre:"L'aiguille droite entre dans deux mailles à la fois"});
module.exports=D;
if(require.main===module){const fs=require('fs');fs.writeFileSync(__dirname+'/../techniques-dessins.js','/* Dessins des techniques, en vectoriel. Fichier fabriqué par outils-dessin/dessins.js : ne pas modifier à la main. */\nwindow.DESSINS = '+JSON.stringify(D,null,1).replace(/\\"/g,'\\"')+';\n');if(process.argv[2])fs.writeFileSync(process.argv[2],`<style>body{margin:0;background:#fffaf2;display:grid;grid-template-columns:repeat(3,300px);gap:10px;--fil:#fdf0cf;--o:#2e2220;--t:#fcaa67;--b:#548687;--a:#f7dcc7}svg{width:300px;border:1px solid #ccc}path{fill:none;stroke-linecap:butt;stroke-linejoin:round}.o{stroke:var(--o);stroke-width:13.5}.n,.t,.b{stroke-width:10.7}.n{stroke:var(--fil)}.t{stroke:var(--t)}.b{stroke:var(--b)}path.a{fill:var(--a);stroke:var(--o);stroke-width:1.5}</style>`+Object.values(D).join(''))}
