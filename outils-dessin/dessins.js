// Fabrique techniques-dessins.js. Lancer : node outils-dessin/dessins.js [planche.html]
// Orange (t) = maille travaillee, bleu (b) = fil neuf, n = le reste du tricot, a = aiguille.
const {W,H,L,Fil,rang,croise,autour,hauts,tissu,aiguille}=require('./moteur.js');
const D={};
const svg=(s,t,miroir)=>`<svg viewBox="0 0 300 196" role="img" aria-label="${t}">${miroir?`<g transform="matrix(-1 0 0 1 300 0)">${s}</g>`:s}</svg>`;
let id=0;const clip=(d,s)=>{const i='c'+(++id);return`<clipPath id="${i}"><path d="${d}"/></clipPath><g clip-path="url(#${i})">${s}</g>`};
const reduit=(k,x,y,s)=>`<g transform="matrix(${k} 0 0 ${k} ${x} ${y})">${s}</g>`;
const X=[57,119,181,243];
const row=(xs,y,c={},o={},g=24)=>rang(xs.map((x,i)=>({x,y,c:c[i],...(o[i]||{})})),{g,d:g});
const fleche=(d,x,y,a)=>`<path class="f" d="${d}"/><path class="fp" transform="translate(${x} ${y}) rotate(${a})" d="M0 0L-11 -6.500V6.500z"/>`;

/* ---- Mailles sur l'aiguille gauche (G), aiguille droite (ad) qui pique
 * type 'k' : par devant, vers l'arriere. 'p' : comme a l'envers, reste devant. 'tbl' : dans le brin arriere.
 * m.nu : pas de maille dessous. m.av 'g' : la jambe avant est a gauche. fil {p,a,b} : fil neuf, morceau [a,b] pose tout devant. */
function geste({ms,ad,type='k',fil,titre,ordre,miroir,basc,base,G=[-20,252],sur='',sous='',fond}){
  const yA=92,b0=base||ms.filter(m=>!m.nu).map(m=>({x:m.x,y:200,c:m.cb})),bas=rang(b0,{g:44,d:24}),h=rang(ms.map(m=>({y:152,h:1.6,...m})),{g:44,d:fil&&fil.lie!==false?0:24});h.ordre=ordre;
  const F=fil&&new Fil([...(fil.lie===false?[]:[h.at(h.b.length)]),...fil.p],()=>'b'),Dr=ad?aiguille(ad.x1,ad.y1,ad.x2,ad.y2):'',Gs=aiguille(G[0],yA,G[1],yA);
  const jambe=(i)=>ms[i].libre?'':ms[i].av==='g'?h.trait(i*10+1.93,i*10+5):h.trait(i*10+5,i*10+8.07),ord=ordre||ms.map((_,i)=>i),av=ord.map(jambe).join('');
  const act=ord.filter(i=>ms[i].pris??ms[i].c==='t');
  let s=sous+(F&&type!=='p'?F.trait():'')+(type==='p'?'':Dr)+h.trait()+bas.trait()+hauts(h);
  if(type==='tbl')s+=clip('M0 99.9H300V196H0z',Dr)+act.map(i=>h.trait(i*10+6,i*10+8.07)).join('');
  s+=Gs+av;
  if(type==='k'&&ad)s+=clip('M0 99.9H300V196H0z',Dr);
  if(type==='p')s+=(F?F.trait():'')+Dr+act.map(jambe).join('');
  return svg(s+(F?F.trait(fil.a,fil.b??F.b.length):'')+sur,titre,miroir)}
const T=(x,o)=>({x,c:'t',...o});
const m3=[{x:36},{x:100},T(205,{w:80})],A1={x1:300,y1:235,x2:128,y2:22};
const m4=[{x:50},T(130,{tx:163,w:72}),T(200,{tx:178,w:72})],A2={x1:312,y1:215,x2:90,y2:52};
const filEnd={p:[[264,134],[252,98],[224,66],[190,64],[160,72],[136,68],[128,52],[144,38],[180,35],[312,46]],a:6};
const AP={x1:312,y1:131,x2:130,y2:73}; // piquer a l'envers

// ---- Monter
{ // montage a l'anglaise : le fil sur le pouce et l'index
  const doigt=(x,y,a)=>`<g transform="translate(${x} ${y}) rotate(${a})"><path class="d" d="M-17 130V6a17 17 0 0 1 34 0V130z"/><path class="ongle" d="M-8 9a8 8 0 0 1 16 0v9h-16z"/></g>`;
  const pouce=new Fil([[158,40],[128,58],[88,74],[56,86],[44,104],[56,120],[84,116],[110,132],[140,204]],()=>'t'),index=new Fil([[158,40],[180,54],[206,62],[236,66],[256,82],[246,100],[224,102],[206,124],[172,204]],()=>'b');
  const Dr=aiguille(320,18,120,42);
  D.coFronde=svg(pouce.trait(3,8)+index.trait(3,8)+doigt(72,84,-14)+doigt(228,72,14)+pouce.trait(0,3.9)+index.trait(0,3.9)+Dr+new Fil([[150,54],[146,36],[156,28],[167,36],[163,54]],()=>'n').trait(),"Le fil est tendu entre le pouce et l'index, l'aiguille est au milieu");
  D.coTrajet=svg(pouce.trait(3,8)+index.trait(3,8)+doigt(72,84,-14)+doigt(228,72,14)+pouce.trait(0,3.9)+index.trait(0,3.9)+Dr+new Fil([[150,54],[146,36],[156,28],[167,36],[163,54]],()=>'n').trait()
    +fleche('M118 50C70 60 60 150 104 138C140 126 130 92 176 92C214 92 218 50 196 46C172 44 150 74 100 92',100,92,150),"L'aiguille passe sous le fil du pouce, attrape celui de l'index et revient par la boucle du pouce")}
{const xs=[50,110,170,230];
 const b=rang(xs.map(x=>({x,y:172,c:'t',tors:1,h:1.35})),{g:44,d:44}),h=rang(xs.map(x=>({x,y:138,c:'b',h:1.31})),{g:44,d:44});
 D.coFini=svg(h.trait()+b.trait()+hauts(b,1.93,8.07)+hauts(h)+aiguille(320,92,-6+20,92)+xs.map((_,i)=>h.trait(i*10+5,i*10+8.07)).join(''),"Une rangée de mailles montées sur l'aiguille")}
{const F=new Fil([[181,113],[204,124],[236,126],[262,112],[272,88],[258,74],[243,84],[239,102],[222,112],[200,110],[181,103]],()=>'b');
 const m=[{x:30},{x:88},T(196,{w:74})],h=rang(m.map(q=>({y:152,h:1.6,...q})),{g:44,d:24}),b=rang(m.map(q=>({x:q.x,y:200})),{g:44,d:24});
 D.ctFini=svg(h.trait()+b.trait()+hauts(h)+F.trait(5)+F.trait(0,5)+h.trait(21.93,24.5)+aiguille(-20,92,300,92)+h.trait(5,8.07)+h.trait(15,18.07)+h.trait(25,27.05)+F.trait(2.4,5),"La boucle neuve est posée sur l'aiguille gauche, à côté des autres")}

// ---- Mailles de base
D.endPique=geste({ms:m3,ad:A1,titre:"L'aiguille droite entre dans la maille par devant, de gauche à droite"});
D.endFil=geste({ms:m3,ad:A1,fil:filEnd,titre:"Le fil passe autour de l'aiguille droite"});
D.endFini=svg(tissu([row(X,204),row(X,156,{2:'t'}),row(X,108,{2:'b'}),row(X,60)]),'Une maille endroit dans le tricot, vue de face');
D.envPique=geste({ms:m3,ad:AP,type:'p',titre:"L'aiguille droite entre dans la maille de droite à gauche et reste devant"});
D.envFil=geste({ms:m3,ad:AP,type:'p',fil:{p:[[262,138],[278,104],[258,60],[212,40],[178,52],[158,76],[154,100],[170,112],[198,98],[236,72],[312,58]],a:6.7},titre:"Le fil passe autour de l'aiguille droite, devant le tricot"});
D.envFini=svg(tissu([row(X,204),row(X,156,{2:'t'}),row(X,108,{2:'b'},{2:{env:1}}),row(X,60)]),'Une maille envers au milieu de mailles endroit : elle forme une petite barre');
{const x3=[57,119,243];D.glFini=svg(tissu([row(X,204),rang(X.map((x,i)=>({x,y:156,c:i==2?'t':'n',h:i==2?2.85:1.85})),{g:24,d:24}),rang(x3.map(x=>({x,y:108,c:'b'})),{g:24,d:24}),row(X,60)]),'La maille glissée est étirée sur deux rangs, le fil passe derrière')}
D.torsPique=geste({ms:m3,ad:{x1:312,y1:166,x2:104,y2:64},type:'tbl',titre:"L'aiguille droite entre dans le brin arrière de la maille"});
D.torsFini=svg(tissu([row(X,204),row(X,156,{2:'t'},{2:{tors:1}}),row(X,108,{2:'b'}),row(X,60)]),'Une maille torse : ses deux brins se croisent');

// ---- Augmenter
{const h=rang([{x:262,y:152,h:1.6}],{d:44}),b=rang([{x:262,y:200}],{g:18,d:44}),Dr=aiguille(320,92,166,92),F=new Fil([[231,152],[221,151],[214,140],[212,116],[212,86],[202,73],[192,84],[190,110],[186,150],[178,210]],()=>'b');
 D.jeteFil=geste({ms:[{x:30},{x:92}],G:[-20,146],titre:"Le fil passe par-dessus l'aiguille droite",sur:F.trait()+h.trait()+b.trait()+hauts(h)+Dr+h.trait(5,8.07)+F.trait(1,5.4)})}
const sup=(o,t,c='t')=>{const xs=[50,150,250],y=[44,97,150,203,256];return svg(tissu([rang([...xs.slice(0,1),...xs.slice(2)].map(x=>({x,y:204})),{g:24,d:24}),rang(xs.map((x,i)=>({x,y:156,...(i==1?{c,...o}:{})})),{g:24,d:24}),rang(xs.map((x,i)=>({x,y:108,c:i==1?(c==='b'?'n':'b'):'n'})),{g:24,d:24}),rang(xs.map(x=>({x,y:60})),{g:24,d:24})]),t)};
D.jeteFini=sup({},'Le jeté forme une maille de plus et un petit trou','b');
const brin=(av,t)=>{ // le brin entre deux mailles, souleve sur l'aiguille gauche ; la maille de droite est deja sur l'aiguille droite
  const ms=[{x:20},{x:78},T(150,{nu:1,w:70,av}),{x:250,libre:1}],h=rang(ms.map(m=>({y:152,h:1.6,...m})),{g:44,d:44}),b=rang([20,78,250].map(x=>({x,y:200})),{g:44,d:44});
  const j=i=>ms[i].av==='g'?h.trait(i*10+1.93,i*10+5):h.trait(i*10+5,i*10+8.07);
  return svg(h.trait()+b.trait()+hauts(h)+aiguille(-20,92,200,92)+aiguille(320,92,216,92)+[0,1,2,3].map(j).join(''),t)};
D.auggLeve=brin('d',"Le brin entre deux mailles est soulevé par devant : sa jambe avant est à droite");
D.augdLeve=brin('g',"Le brin entre deux mailles est soulevé par derrière : sa jambe avant est à gauche");
D.auggFini=sup({tors:1},"L'augmentation est torse, son brin de devant monte vers la gauche");
D.augdFini=sup({tors:-1},"L'augmentation est torse, son brin de devant monte vers la droite");
{const xs=[45,150,255];D.kfbFini=svg(tissu([rang(xs.map(x=>({x,y:204})),{g:24,d:24}),rang(xs.map((x,i)=>({x,y:156,c:i==1?'t':'n',w:i==1?130:W,n:i==1?.065:.13})),{g:24,d:24}),
 rang([{x:45,y:108},{x:131,tx:116,y:108,c:'b',w:62,n:.105,env:'g'},{x:169,tx:184,y:108,c:'b',w:62,n:.105},{x:255,y:108}],{g:24,d:24}),rang([45,116,184,255].map(x=>({x,y:60})),{g:24,d:24})]),'Deux mailles sortent de la même maille, celle de gauche porte une petite barre')}

// ---- Diminuer
function dim(ordre,titre,env){const e=env?{env:1}:{},o=q=>({...q,...e}),x2=[57,150,243];
 const r1=rang(X.map((x,i)=>o({x,y:156,...(i==1?{tx:146,w:80,c:'t'}:i==2?{tx:154,w:80,c:'t'}:{})})),{g:24,d:24});r1.ordre=ordre;
 const rs=[rang(X.map(x=>o({x,y:204})),{g:24,d:24}),r1,rang(x2.map((x,i)=>o({x,y:108,c:i==1?'b':'n'})),{g:24,d:24}),rang(x2.map(x=>o({x,y:60})),{g:24,d:24})];
 if(!env)return svg(tissu(rs),titre);
 // vu sur l'envers : la maille du dessus d'abord, puis tout le bas des mailles par-dessus
 const[b,m,n,h]=rs,t=(r,i)=>r.trait(i*10+1.93,i*10+8.07);
 return svg(h.trait()+n.trait()+ordre.map(i=>i==1||i==2?t(m,i):'').join('')+m.trait()+ordre.map(i=>t(m,i)).join('')+b.trait()+hauts(m)+hauts(n)+hauts(h),titre)}
D.k2Pique=geste({ms:m4,ordre:[0,2,1],ad:A2,titre:"L'aiguille droite entre dans deux mailles à la fois"});
D.k2Fini=dim([0,3,2,1],'Deux mailles réunies en une seule, penchée vers la droite');
D.sskFini=dim([0,3,1,2],'Deux mailles réunies en une seule, penchée vers la gauche');
const m2=[{x:36},T(130,{tx:146,w:72}),T(200,{tx:184,w:72})];
D.sskGlisse=geste({ms:[{x:50},{x:120},T(212,{w:74})],ad:{x1:300,y1:243,x2:135,y2:22},titre:"L'aiguille droite prend une maille comme pour la tricoter à l'endroit"});
D.sskPique=geste({ms:m2,ordre:[0,1,2],ad:{x1:312,y1:128,x2:88,y2:78},type:'p',miroir:1,titre:"L'aiguille gauche entre dans les deux mailles glissées, par devant"});
// passer une maille par-dessus l'autre (vu en miroir : les mailles sont sur l'aiguille droite)
const passe=(c,av,t)=>geste({ms:[{x:36,av:'g'},T(120,{w:74,pris:1,av}),{x:206,w:66,c,pris:0,av:'g'}],ad:{x1:312,y1:130,x2:66,y2:79},type:'p',miroir:1,titre:t,sur:fleche('M112 52C130 14 230 6 268 58',268,58,62)});
D.ssPasse=passe('b','d',"La maille glissée passe par-dessus la maille tricotée");
D.env2Pique=geste({ms:m4,ordre:[0,2,1],ad:{x1:312,y1:128,x2:88,y2:78},type:'p',titre:"L'aiguille droite entre dans deux mailles à la fois, comme pour une maille envers"});
D.env2Fini=dim([0,3,2,1],"Deux mailles envers réunies en une seule, vues sur l'envers",1);
{const xs=[30,90,150,210,270],x2=[30,150,270],r1=rang(xs.map((x,i)=>({x,y:156,...(i>0&&i<4?{tx:150+(i-2)*9,w:i==2?78:84,c:'t'}:{})})),{g:24,d:24});r1.ordre=[0,4,2,1,3];
 D.sdFini=svg(tissu([rang(xs.map(x=>({x,y:204})),{g:24,d:24}),r1,rang(x2.map((x,i)=>({x,y:108,c:i==1?'b':'n'})),{g:24,d:24}),rang(x2.map(x=>({x,y:60})),{g:24,d:24})]),'Trois mailles réunies en une seule, penchée vers la gauche')}

// ---- Torsades (la maille orange est celle qui attend)
function torsade(devant,titre){const xs=[40,96,152,208,264,320],tx=[40,208,264,96,152,320],y=[330,270,176,116,56],o=(yy,q=()=>({}))=>rang(xs.map((x,i)=>({x,y:yy,...q(i)})),{g:24,d:24});
 const r=o(270,i=>i>0&&i<5?{tx:tx[i],h:2.82,lc:.95,w:58,c:i>2?'t':'n'}:{h:2.82}),or=[3,4],cr=[1,2];r.ordre=[0,5,...(devant?[...cr,...or]:[...or,...cr])];
 const rs=[o(318),r,o(176),o(128),o(80),o(32)];
 return svg(reduit(.8,6,-34,tissu(rs)),titre)}
function attente(devant,titre){const ms=[{x:36},{x:96}],h=rang(ms.map(m=>({y:152,h:1.6,...m})),{g:44,d:5}),b=rang([36,96,172,232].map(x=>({x,y:200})),{g:44,d:44});
 const y=devant?110:60,k=devant?1.24:2.25,o=rang([172,232].map(x=>({x,y:152,h:k,c:'t'})),{g:9,d:44}),cn=(()=>{const e=7,a=144,z=290;return`<path class="a" d="M${a} ${y}Q${a+5} ${y-e} ${a+24} ${y-e}H${z-24}Q${z-5} ${y-e} ${z} ${y}Q${z-5} ${y+e} ${z-24} ${y+e}H${a+24}Q${a+5} ${y+e} ${a} ${y}z"/>`})(),G=aiguille(-20,92,devant?160:150,92);
 const av=(r,n)=>[...Array(n)].map((_,i)=>r.trait(i*10+5,i*10+8.07)).join('');
 return svg(h.trait()+o.trait()+b.trait()+hauts(h)+hauts(o)+(devant?G+av(h,2)+cn+av(o,2):cn+av(o,2)+G+av(h,2)),titre)}
D.c4fAttend=attente(1,"Deux mailles attendent sur l'aiguille à torsades, devant le tricot");
D.c4bAttend=attente(0,"Deux mailles attendent sur l'aiguille à torsades, derrière le tricot");
D.c4fFini=torsade(1,'Les deux mailles oranges passent devant, vers la gauche');
D.c4bFini=torsade(0,'Les deux mailles oranges passent derrière, les deux autres montent vers la droite');

// ---- Rangs raccourcis
D.dsGlisse=geste({ms:m3,ad:AP,type:'p',fil:{p:[[258,157],[284,170],[312,176]],a:0},titre:"La première maille est glissée, fil devant"});
{const xs=[46,108,170],h=rang([T(62,{joint:.17,y:152,h:1.6,tx:54,w:54}),T(88,{y:152,h:1.6,tx:94,w:54}),{x:170,y:152,h:1.6},{x:232,y:152,h:1.6}],{g:30,d:44}),b=rang([75,170,232].map((x,i)=>({x,y:200,w:i?W:112})),{g:44,d:44});
 D.dsDouble=svg(h.trait()+b.trait()+hauts(h)+aiguille(320,92,20,92)+[0,1,2,3].map(i=>h.trait(i*10+5,i*10+8.07)).join(''),"La maille tirée montre ses deux brins sur l'aiguille : c'est la maille double")}
D.dsEnsemble=geste({ms:[{x:40},T(162,{joint:.17,tx:156,w:62}),T(188,{tx:184,w:62})],base:[{x:40,y:200},{x:175,y:200,w:112}],ordre:[0,2,1],ad:{x1:312,y1:215,x2:90,y2:52},titre:"L'aiguille droite entre dans les deux brins de la maille double"});

// ---- Finir
D.rabPasse=passe('t','g',"La première maille passe par-dessus la deuxième");
{const c=[];for(let i=0;i<5;i++){const x=22+i*62;c.push(new Fil([[x+62,72],[x+44,72],[x+20,60],[x-4,64],[x-10,74],[x-4,84],[x+20,86],[x+44,76],[x+62,75]],()=>'b'))}
 D.rabFini=svg(tissu([row(X,216),row(X,168),rang(X.map(x=>({x,y:120,h:1.25})),{g:24,d:24})])+c.map(f=>f.trait()).join(''),'Le bord rabattu forme une chaînette')}
{const r=[row(X,216),row(X,168,{2:'t'})];
 D.relPique=svg(tissu(r)+aiguille(300,271,128,30)+r[1].trait(22.2,25.5),"L'aiguille entre dans une maille du bord, de l'avant vers l'arrière")}
D.relFini=(()=>{const h=rang(X.map(x=>({x,y:152,h:1.6,c:'b'})),{g:24,d:24}),b=row(X,200,{0:'t',1:'t',2:'t',3:'t'});return svg(h.trait()+b.trait()+hauts(h)+aiguille(320,92,14,92)+[0,1,2,3].map(i=>h.trait(i*10+5,i*10+8.07)).join(''),"Une rangée de mailles neuves sort du bord")})();
{const b=[row(X,210),row(X,162)],m=row(X,114,{0:'b',1:'b',2:'b',3:'b'}),h=[row(X,66),row(X,18)];
 const hs=(r,k)=>[...Array(k)].map((_,i)=>r.trait(i*10+1.93,i*10+8.07)).join('');
 D.graftFil=svg(h[1].trait()+h[0].trait()+m.trait(0,20)+b[1].trait()+b[0].trait()+hauts(b[1])+hs(m,2)+hauts(h[0])+hauts(h[1])+aiguille(236,120,310,104,8)+new Fil([m.at(19.4),m.at(19.7),m.at(20),[166,111],[188,118],[216,124],[246,117]],()=>'b').trait(),"Le fil neuf relie les mailles du bas à celles du haut, une par une",1);
 D.graftFini=svg(tissu([...b,m,...h]),'Le rang cousu ressemble à un rang tricoté')}
module.exports=D;
if(require.main===module){const fs=require('fs');fs.writeFileSync(__dirname+'/../techniques-dessins.js','/* Dessins des techniques, en vectoriel. Fichier fabriqué par outils-dessin/dessins.js : ne pas modifier à la main. */\nwindow.DESSINS = '+JSON.stringify(D,null,1)+';\n');
if(process.argv[2])fs.writeFileSync(process.argv[2],`<style>body{margin:0;background:#fffaf2;display:grid;grid-template-columns:repeat(4,300px);gap:6px;font:12px sans-serif}svg{width:300px;border:1px solid #ccc;display:block}path{fill:none;stroke-linejoin:round}.o{stroke:#2e2220;stroke-width:13.5}.n,.t,.b{stroke-width:10.7}.n{stroke:#fdf0cf}.t{stroke:#fcaa67}.b{stroke:#548687}path.a{fill:#e2cea4;stroke:#2e2220;stroke-width:1.5}.d{fill:#f7dcc7;stroke:#2e2220;stroke-width:1.5}.ongle{fill:#fffaf2;stroke:#2e2220;stroke-width:1.2}.f{stroke:#b83a24;stroke-width:3.5;stroke-dasharray:7 5}.fp{fill:#b83a24}</style>`+Object.entries(D).map(([k,s])=>`<div>${k}${s}</div>`).join(''))}
