// Dessine du fil qui passe dessus / dessous. Couleurs = variables CSS, donc clair et sombre.
const W=62,H=48,L=11; // largeur d'une maille, hauteur d'un rang, epaisseur du fil
const f=n=>+n.toFixed(1), mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
class Fil{ // courbe Catmull-Rom ; t entier = point de controle
  constructor(pts,coul=()=>'n',ep=L){this.p=pts;this.c=coul;this.e=ep;
    this.b=pts.slice(0,-1).map((p,i)=>{const a=pts[i-1]||p,q=pts[i+1],z=pts[i+2]||q,k=6;return[p,[p[0]+(q[0]-a[0])/k,p[1]+(q[1]-a[1])/k],[q[0]-(z[0]-p[0])/k,q[1]-(z[1]-p[1])/k],q]})}
  at(t){const i=Math.min(this.b.length-1,Math.max(0,Math.floor(t))),u=t-i;let q=this.b[i];while(q.length>1)q=q.slice(1).map((x,j)=>mix(q[j],x,u));return q[0]}
  coupe(i,u,v){let q=this.b[i];const sp=(q,t)=>{const g=[],d=[];while(q.length){g.push(q[0]);d.unshift(q[q.length-1]);q=q.slice(1).map((x,j)=>mix(q[j],x,t))}return[g,d]};
    if(v<1)q=sp(q,v)[0];if(u>0)q=sp(q,v<1?u/v:u)[1];return q}
  d(a,b){let s='';for(let i=Math.floor(a);i<b&&i<this.b.length;i++){const q=this.coupe(i,Math.max(0,a-i),Math.min(1,b-i));if(!s)s='M'+q[0].map(f).join(' ');s+='C'+q.slice(1).map(p=>p.map(f).join(' ')).join(' ')}return s}
  trait(a=0,b=this.b.length){let s=`<path class="o" d="${this.d(a,b)}"/>`,i=a; // contour puis couleurs
    const eps=.04;while(i<b){let c=this.c(i+1e-6),j=Math.min(b,Math.floor(i)+1);while(j<b&&this.c(j+1e-6)===c)j=Math.min(b,Math.floor(j)+1);s+=`<path class="${c}" d="${this.d(Math.max(0,i-eps),Math.min(this.b.length,j<b?j:j+eps))}"/>`;i=j}return s}
}
// un rang : mailles {x,tx(tete),y,c}; 9 points par maille
const PM=9;
function rang(ms,{g=0,d=0,h=1.85}={}){const p=[],c=[];ms.forEach((m,i)=>{const w=m.w||W,x=m.x,t=m.tx??x,y=m.y,k=m.h||h,z=m.tors?-1:1,c8=m.lc||.8,av=ms[i-1],ap=ms[i+1],
    l=av?(x-av.x)/2:w/2+0,r=ap?(ap.x-x)/2:w/2;
    const lx=u=>x+(t-x)*u;
    if(!i)p.push([x-l-g,y]);
    const n=m.n||(m.tors?.16:.13),jg=av&&av.joint||0,jd=m.joint||0; // joint : deux boucles soudees plus haut que leur base
    p.push([x-l*.62,y-H*(.1+jg)],[lx(.05)-w*n,y-H*.5],[lx(c8)-z*w*.35,y-H*(k-.5)],[lx(1)-z*w*.265,y-H*(k-.12)],[t,y-H*k],[lx(1)+z*w*.265,y-H*(k-.12)],[lx(c8)+z*w*.35,y-H*(k-.5)],[lx(.05)+w*n,y-H*.5],[x+r*.62,y-H*(.1+jd)]);
    p.push(ap?[x+r,y+H*(.06-jd)]:[x+r+d,y]);
  });
  // chaque maille occupe 10 intervalles
  const fil=new Fil(p,t=>(ms[Math.min(ms.length-1,Math.floor(t/10))].c)||'n');fil.ms=ms;return fil}
function croise(a,b,n=14){const r=[],A=[],B=[];for(let t=0;t<=a.b.length;t+=1/n)A.push([t,...a.at(t)]);for(let t=0;t<=b.b.length;t+=1/n)B.push([t,...b.at(t)]);
  for(let i=0;i<A.length-1;i++)for(let j=0;j<B.length-1;j++){if(a===b&&Math.abs(i-j)<n)continue;const[p,q,s,u]=[A[i],A[i+1],B[j],B[j+1]];const d=(q[1]-p[1])*(u[2]-s[2])-(q[2]-p[2])*(u[1]-s[1]);if(!d)continue;
    const x=((s[1]-p[1])*(u[2]-s[2])-(s[2]-p[2])*(u[1]-s[1]))/d,y=((s[1]-p[1])*(q[2]-p[2])-(s[2]-p[2])*(q[1]-p[1]))/d;if(x>=0&&x<1&&y>=0&&y<1)r.push([p[0]+x/n,s[0]+y/n])}return r}
// morceau de fil autour de t, long de +-len px
function autour(fil,t,len){let a=t,b=t,s=0,p=fil.at(t);while(s<len&&a>0){a=Math.max(0,a-.03);const q=fil.at(a);s+=Math.hypot(q[0]-p[0],q[1]-p[1]);p=q}s=0;p=fil.at(t);while(s<len&&b<fil.b.length){b=Math.min(fil.b.length,b+.03);const q=fil.at(b);s+=Math.hypot(q[0]-p[0],q[1]-p[1]);p=q}return fil.trait(a,b)}
// Le fil neuf passe derriere les jambes du rang du dessous, puis devant sa tete :
// tous les rangs a plat (le plus haut dessous), puis on repose le haut de chaque maille par-dessus.
const NU=1.93,MU=8.07;
const hauts=(r,a=NU,b=MU)=>(r.ordre||r.ms.map((_,i)=>i)).map(i=>{const m=r.ms[i],t=(u,v)=>r.trait(i*10+u,i*10+v);
  if(m.env&&a===NU)return t(0,a)+(m.env==='g'?'':t(b,10)); // maille envers : le bas passe devant, la tete du dessous reste devant
  if(m.tors)return m.tors>0?t(a,5)+t(5,b):t(5,b)+t(a,5); // tors 1 : le brin parti de droite est devant ; -1 : celui de gauche
  return t(a,b)}).join('');
const tissu=rs=>[...rs].reverse().map(r=>r.trait()).join('')+rs.slice(1).map(r=>hauts(r)).join('');
function aiguille(x1,y1,x2,y2,e=15,cl='a'){ // pointe en (x2,y2)
  const a=Math.atan2(y2-y1,x2-x1),n=[-Math.sin(a)*e/2,Math.cos(a)*e/2],u=[Math.cos(a),Math.sin(a)],P=26,b=[x2-u[0]*P,y2-u[1]*P],q=(p,s,k=0,m=1)=>f(p[0]+n[0]*s*m-u[0]*k)+' '+f(p[1]+n[1]*s*m-u[1]*k);
  return`<path class="${cl}" d="M${q([x1,y1],1)}L${q(b,1)}Q${q([x2,y2],1,P*.45,1)} ${q([x2,y2],1,1,.25)}Q${q([x2,y2],0,-1.5)} ${q([x2,y2],-1,1,.25)}Q${q([x2,y2],-1,P*.45,1)} ${q(b,-1)}L${q([x1,y1],-1)}"/>`}
module.exports={W,H,L,Fil,rang,croise,autour,hauts,tissu,aiguille};
