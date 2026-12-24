// S line front (model year 2019) for the A4's 3D model: outlines measured on photos, in the model's units: [z, y]
import {fillTriangles,maxFilter} from '../../web/js/raster.js';
import {hull} from './hull.mjs';
import {RAMP,SHADES} from './rs4.mjs';
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const line=P=>z=>{if(z<=P[0][0])return P[0][1];for(let i=1;i<P.length;i++)if(z<=P[i][0])return P[i-1][1]+(P[i][1]-P[i-1][1])*(z-P[i-1][0])/(P[i][0]-P[i-1][0]);return P.at(-1)[1]};
const along=(p,n)=>{const len=[0];for(let i=1;i<p.length;i++)len.push(len[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));return Array.from({length:n+1},(_,k)=>{const t=len.at(-1)*k/n;let i=1;while(i<p.length-1&&len[i]<t)i++;return lerp(p[i-1],p[i],(t-len[i-1])/(len[i]-len[i-1]||1))})};
const TOP=[[.641,.511],[.688,.585],[.739,.650],[.909,.672],[1.05,.695],[1.19,.714]],OUT=[[1.19,.714],[1.228,.712],[1.236,.60],[1.238,.461]],BOT=[[.641,.511],[.788,.486],[.88,.471],[.973,.459],[1.053,.453],[1.236,.459]];
const CREASE=[[.741,.676],[.873,.716],[1.05,.759],[1.17,.782],[1.225,.785],[1.252,.74],[1.258,.60],[1.256,.45]];
const U1=[[.898,.668],[.986,.460],[1.158,.462],[1.152,.700]],U0=[[.914,.668],[.997,.483],[1.131,.483],[1.124,.696]],FOG=[1.063,.598,.040];
const BOX=[.63,.445,.61,.28];                       // the painted opening: z, y, width, height
export const SPOT={AU492:[1312,1336,228,104],AU491:[1071,1263,365,168]};
export const LIFT=66;                                       // body texture: how bright the shadow becomes
const topY=line(TOP),botY=line(BOT);

/** where the trims' tones are, as parts of the picture (x0, y0, x1, y1): dark with the black optic, like the grille's frame */
export const TRIMS=[[2*.0125/.61+.0005,0,4*.0125/.61,.053/.28]];
/** plain tones for the other new parts, in the picture's corner that is not seen */
const TONES={black:5,dark:26,trim:225,edge:150},toneAt=k=>[.6365+.0125*Object.keys(TONES).indexOf(k),.700];
/** the opening's picture (grey 0..255, w x h): honeycomb, fog lamp's pocket, air slot; sampled 4 x 4 */
export function opening(w,h){const out=new Uint8Array(w*h),K=4,seg=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)};
 const legIn=y=>U1[0][0]+(U1[1][0]-U1[0][0])*(U1[0][1]-y)/(U1[0][1]-U1[1][1]),legOut=y=>U0[2][0]+(U0[3][0]-U0[2][0])*(y-U0[2][1])/(U0[3][1]-U0[2][1]);
 const shade=(z,y)=>{if(y>.672&&z<.682){const k=Object.keys(TONES)[Math.max(0,Math.min(3,Math.floor((z-.63)/.0125)))];return TONES[k]}const t=topY(z),b=botY(z),dt=t-y,db=y-b;
  if(z>1.142)return 3+10*Math.max(0,1-(z-1.142)/.012);                                                  // air slot
  if(z<legIn(y)){                                                                                        // honeycomb: wider than high
   const px=.041,py=.0205,r=Math.floor((y-.44)/py),best=[];for(let q=r-1;q<=r+2;q++){const c=Math.round((z-(q&1?px/2:0))/px)*px+(q&1?px/2:0);for(const o of [-px,0,px])best.push([c+o,.44+q*py])}
   let d=[9,9];for(const [cz,cy] of best){const e=Math.hypot((z-cz)/px,(y-cy)/(py*1.16));d=e<d[0]?[e,d[0]]:e<d[1]?[d[0],e]:d}
   const wall=Math.max(0,1-(d[1]-d[0])/.24),lit=.6+.4*Math.min(1,db/.14);let v=11+36*wall*lit;const near=Math.min(dt,db);if(near<.012)v=near<.007?34:14;return v*(1-.45*Math.max(0,1-dt/.05))}
  // pocket: a panel that comes forward towards the bottom, the lamp in a bowl
  const f=Math.hypot(z-FOG[0],y-FOG[1]);const wedge=Math.max(0,1-Math.abs(z-1.04)/(.03+.5*Math.max(0,.60-y))),leftLit=Math.max(0,1-(z-legIn(y))/.09);let v=34+30*leftLit+30*Math.max(0,1-db/.16)+44*wedge*Math.max(0,1-Math.abs(y-.52)/.07);v*=1-.5*Math.max(0,1-dt/.045);if(f<FOG[2]*1.12)v=7;
  if(f<FOG[2]*.88){v=17;const g=Math.hypot(z-FOG[0]+.008,y-FOG[1]-.012);if(g<.017)v=150*(1-g/.017)**.7+17}return v};
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){let s=0;for(let a=0;a<K;a++)for(let b=0;b<K;b++)s+=shade(BOX[0]+BOX[2]*(i+(a+.5)/K)/w,BOX[1]+BOX[3]*(1-(j+(b+.5)/K)/h));out[j*w+i]=Math.max(0,Math.min(255,Math.round(s/K/K)))}return out}

export function build(m,atlas,region,id){const X=hull(m);m={...m,subs:m.subs.map(s=>({mat:s.mat,indices:[...s.indices]}))};const pos=[...m.positions],nor=[...m.normals],uvs=[...m.uvs],S=2048,count={};
 // ---- take out what is replaced
 let gone=0,goneB=0,made=0;
 const cutOut=(mat,polys)=>{const s=m.subs.find(x=>x.mat===mat),keep=[];const add=v=>{pos.push(...v.slice(0,3));nor.push(...v.slice(3,6));uvs.push(...v.slice(6,8));return pos.length/3-1},vert=i=>[pos[3*i],pos[3*i+1],pos[3*i+2],nor[3*i],nor[3*i+1],nor[3*i+2],uvs[2*i],uvs[2*i+1]];
  for(let t=0;t<s.indices.length;t+=3){const I=s.indices.slice(t,t+3),V=I.map(vert);if(V.some(v=>v[0]>-2.6)||V.every(v=>v[1]>.8)||V.every(v=>Math.abs(v[2])>1.3&&v[1]>.49)){keep.push(...I);continue}
   let parts=[V],touched=false;for(const side of [1,-1])for(const P of polys){const next=[];for(let q of parts){const outside=[];let inside=q;for(let e=0;e<P.length&&inside.length;e++){const a=P[e],b=P[(e+1)%P.length],f=v=>(b[0]-a[0])*(v[1]-a[1])-(b[1]-a[1])*(v[2]*side-a[0]);const I2=[],O=[];for(let k=0;k<inside.length;k++){const p=inside[k],n=inside[(k+1)%inside.length],fp=f(p),fn=f(n);(fp>=0?I2:O).push(p);if(fp>=0!==fn>=0){const x=lerp(p,n,fp/(fp-fn));I2.push(x);O.push(x)}}if(O.length>2)outside.push(O);inside=I2.length>2?I2:[]}
     const area=v=>{let a=0;for(let k=1;k+1<v.length;k++)a+=Math.abs((v[k][1]-v[0][1])*(v[k+1][2]-v[0][2])-(v[k][2]-v[0][2])*(v[k+1][1]-v[0][1]));return a};if(inside.length&&area(inside)>1e-7){touched=true;next.push(...outside.filter(o=>area(o)>2e-6))}else next.push(q)}parts=next}
   if(!touched){keep.push(...I);continue}mat===336?gone++:goneB++;for(const q of parts){const id=q.map(add);for(let k=1;k+1<id.length;k++){keep.push(id[0],id[k],id[k+1]);made++}}}s.indices=keep};
 const ring=[...BOT.slice().map(([z,y])=>[z,y]),...OUT.slice(0,-1).reverse(),...TOP.slice(1,-1).reverse()];               // counter-clockwise in (z, y)
 const LOW=[[[-.02,.30],[.641,.30],[.641,.511],[-.02,.509]],[[.641,.30],[.973,.30],[.973,.459],[.641,.511]],[[.973,.30],[1.40,.30],[1.40,.482],[1.236,.482],[.973,.459]],[[1.226,.45],[1.254,.45],[1.254,.776],[1.226,.776]]];
 const over=ring.map(([z,y])=>TOP.some(t=>t[0]===z&&t[1]===y)&&z>.80?[z,y+.007]:[z,y]);          // a little higher under the blade, which covers it
 cutOut(336,[over,...LOW]);cutOut(337,[over,...LOW]);
 // inner edges of the old opening
 {const s=m.subs.find(x=>x.mat===336),k=[];for(let t=0;t<s.indices.length;t+=3){const v=[0,1,2].map(j=>[pos[3*s.indices[t+j]],pos[3*s.indices[t+j]+1],Math.abs(pos[3*s.indices[t+j]+2])]);if(v.every(p=>p[0]<-2.7&&p[2]>.625&&p[2]<1.262&&p[1]>.43&&p[1]<.745&&p[0]>X(p[1],Math.min(1.25,p[2]))+.006))gone++;else k.push(...s.indices.slice(t,t+3))}s.indices=k}
 // ---- texels
 const texel=(mat,want,reg)=>{let best=1e9,uv=[0,0];for(const i of m.subs.find(s=>s.mat===mat).indices){const x=Math.floor((((m.uvs[2*i]%1)+1)%1)*S),y=Math.floor((((1-m.uvs[2*i+1])%1+1)%1)*S);if(x<4||y<4||x>S-5||y>S-5)continue;let e=0;for(let a=-3;a<=3;a+=3)for(let b=-3;b<=3;b+=3){const o=(y+a)*S+x+b;e+=Math.abs(atlas[o]-want)+(reg&&region[o]!==1?99:0)}if(e<best){best=e;uv=[m.uvs[2*i],m.uvs[2*i+1]]}}return uv};
 const swatch=k=>{const [z,y]=toneAt(k);return[(SPOT[id][0]+SPOT[id][2]*(z-BOX[0])/BOX[2])/S,1-(SPOT[id][1]+SPOT[id][3]*(1-(y-BOX[1])/BOX[3]))/S]};
 const UV={gloss:swatch('black'),dark:swatch('dark'),trim:swatch('trim'),edge:swatch('edge'),body:texel(336,66,true),lip:texel(336,78,true),bright:texel(336,90,true),black:texel(337,8),grey:texel(337,150),light:texel(337,215)},paint=new Set(['band','body','lip','bright','pic','gloss','dark','trim','edge']);
 // ---- how bright Audi's metal is next to a point, and at such a height and for such a direction on the whole front (its shading is in the texture)
 const wrap=v=>((v%1)+1)%1,metal=[...new Set(m.subs.find(s=>s.mat===336).indices)].map(i=>{const x=pos[3*i],y=pos[3*i+1],z=Math.abs(pos[3*i+2]);if(x>-2.6||y<.42||y>1.05)return null;const u=Math.floor(wrap(uvs[2*i])*S),v=Math.floor(wrap(1-uvs[2*i+1])*S),t=[];
  for(let a=-6;a<=6;a+=3)for(let b=-6;b<=6;b+=3){const o=Math.max(0,Math.min(S-1,v+a))*S+Math.max(0,Math.min(S-1,u+b));if(region[o]===1)t.push(atlas[o])}t.sort((p,q)=>p-q);return t.length>12?[x,y,z,nor[3*i+1],Math.max(t[t.length>>1],y<.86?LIFT-4:0),[nor[3*i],nor[3*i+1],nor[3*i+2]*Math.sign(pos[3*i+2]||1)]]:null}).filter(Boolean);
 const tone=(p,n)=>{let q=0,w=1e-9,u=0,g=1e-9,near=9;for(const [x,y,z,ny,t] of metal){const d=Math.hypot(x-p[0],y-p[1],z-Math.abs(p[2]));near=Math.min(near,d);const k=1/(d+.03)**3;q+=t*k;w+=k;const e=Math.exp(-(((y-p[1])/.06)**2)-((ny-n[1])/.25)**2-((z-Math.abs(p[2]))/.35)**2);u+=t*e;g+=e}const here=Math.exp(-((near/.06)**2));return here*q/w+(1-here)*(g>1e-6?u/g:LIFT)};
 const [ax,ay,aw,ah]=RAMP[id],MORE={band:-2,body:0,lip:6,bright:14},ramp=(kind,p,n)=>[(ax+3.5+(aw-7)*Math.max(0,Math.min(1,(tone(p,n)+MORE[kind]-SHADES[0])/(SHADES[1]-SHADES[0]))))/S,1-(ay+ah/2)/S];
 // the way Audi's metal faces at the corner
 const faces=(p)=>{const o=[0,0,0];for(const [x,y,z,,,n] of metal){if(z<1.2)continue;const k=Math.exp(-(((x-p[0])/.05)**2)-((y-p[1])/.06)**2);for(let i=0;i<3;i++)o[i]+=k*n[i]}const l=Math.hypot(...o);return l>1e-6?[o[0]/l,o[1]/l,o[2]/l*Math.sign(p[2])]:null};
 const sub=k=>m.subs.find(s=>s.mat===(paint.has(k)?336:337)).indices;
 const [sx,sy,sw,sh]=SPOT[id],picUV=(z,y)=>[(sx+sw*Math.max(.004,Math.min(.996,(z-BOX[0])/BOX[2])))/S,1-(sy+sh*Math.max(.008,Math.min(.992,1-(y-BOX[1])/BOX[3])))/S];
 // ---- on the bumper's surface: out in front of it, along its normal
 const point=(y0,z,out,side)=>{const e=.02,az=Math.abs(z),y=Math.max(.435,y0),gy=(X(y+e,az)-X(y-e,az))/(2*e),gz=(X(y,Math.min(1.262,az+e))-X(y,az-e))/(Math.min(1.262,az+e)-az+e),l=Math.hypot(1,gy,gz);return[X(y,az)-out/l+(y-y0)*.10,y0+(y0<.435?0:out*gy/l),(az+out*gz/l)*side]};
 const skin=(y,z,side)=>{const a=point(y,z,0,side),b=point(y,z,.05,side),n=b.map((v,i)=>v-a[i]),l=Math.hypot(...n);return n.map(v=>v/l)};
 const grid=(rows,kind,uvOf,normal,own)=>{const h=rows.length,w=rows[0].length,at=pos.length/3,P=(r,c)=>rows[Math.max(0,Math.min(h-1,r))][Math.max(0,Math.min(w-1,c))];
  for(let r=0;r<h;r++)for(let c=0;c<w;c++){let n=normal;if(!n){const u=P(r,c+1).map((v,i)=>v-P(r,c-1)[i]),q=P(r+1,c).map((v,i)=>v-P(r-1,c)[i]);n=[u[1]*q[2]-u[2]*q[1],u[2]*q[0]-u[0]*q[2],u[0]*q[1]-u[1]*q[0]];const l=Math.hypot(...n)||1;n=n.map(v=>v/l*(n[0]>0?-1:1));if(own){const [t,q]=own(r,c);n=n.map((v,i)=>v*(1-t)+q[i]*t);const k=Math.hypot(...n);n=n.map(v=>v/k)}}pos.push(...P(r,c));nor.push(...n);uvs.push(...(uvOf?uvOf(r,c):MORE[kind]!==undefined?ramp(kind,P(r,c),n):UV[kind]))}
  for(let r=0;r+1<h;r++)for(let c=0;c+1<w;c++){const o=at+r*w+c;sub(kind).push(o,o+1,o+w+1,o,o+w+1,o+w);const k=paint.has(kind)?'paint':'black';count[k]=(count[k]||0)+2}};
 // the car's flank behind the corner: [x, z] at a height
 const flank=y=>{let z=0;const X1=-2.86;for(const i of new Set(m.subs.find(s=>s.mat===336).indices)){const x=pos[3*i],a=pos[3*i+1],b=Math.abs(pos[3*i+2]);if(Math.abs(x-X1)<.09&&Math.abs(a-y)<.09)z=Math.max(z,b)}return[X1,(z||1.27)+.003]};
 for(const side of [1,-1]){const G=(rows,k,uv,n,soft)=>grid(rows.map(r=>r.map(([z,y,o])=>point(y,z,o,side))),k,uv,n,soft&&((r,c)=>[soft[r],skin(rows[r][c][1],rows[r][c][0],side)]));
  // the opening, a little behind the bumper, with its walls
  const n=12,zz=Array.from({length:n+1},(_,i)=>.641+(1.224-.641)*i/n),deep=z=>-.032*Math.min(1,(z-.641)/.10),rows=[0,.5,1].map(t=>zz.map(z=>{const a=Math.min(topY(z),line([[1.19,.714],[1.214,.70],[1.227,.69]])(z)),b=botY(z);return[z,a+(b-a)*t]}));
  G(rows.map(r=>r.map(([z,y])=>[z,y,deep(z)])),'pic',(r,c)=>picUV(...rows[r][c]),[-.86,-.48,.18*side]);
  const rim=along([...TOP,...OUT.slice(1)],14),low=along(BOT,10);
  G([rim.map(p=>[...p,p[0]<.75?-.0008:.004]),rim.map(p=>[...p,deep(p[0])-.004])],'gloss',null,[-.45,-.89,0]);
  G([low.map(p=>[...p,deep(p[0])-.004]),low.map(p=>[p[0],p[1]-.012,.004])],'gloss',null,[-.45,-.89,0]);
  // the U around the lamp's pocket
  const Lg=(o,i,n,k)=>G([along(o,n).map(p=>[...p,-.016]),along(o,n).map((p,j)=>[...lerp(p,along(i,n)[j],.3),k]),along(i,n).map(p=>[...p,k-.004]),along(i,n).map(p=>[...lerp(p,FOG,.03),-.026])],'trim');
  Lg([U1[0],U1[1]],[U0[0],U0[1]],4,.004);Lg([U1[1],[1.02,.459],U1[2]],[U0[1],[1.02,.482],U0[2]],5,.008);Lg([U1[2],U1[3]],[U0[2],U0[3]],4,.006);
  // blade: from the crease down to the opening, coming forward; folds round the corner
  const N=12,UPN=[-.60,.77,.22*side],CR=[[.748,.674],[.873,.713],[1.05,.755],[1.17,.780],[1.222,.788]],E=along(CR,N),I=along([[.748,.667],[.80,.664],[.909,.674],[1.05,.697],[1.17,.713],[1.222,.714]],N),w=i=>Math.min(1,.04+i/N*1.05)*(i>N-4?1-.24*(i-N+4):1),turn=i=>Math.max(0,(i-N+4)/4)*.75,B=E.map(([z,y],i)=>[z,Math.max(I[i][1]+.002,y-.046*w(i))]),g=i=>Math.min(1,(i/5)**1.1),H=.017;
  grid([E.map(([z,y])=>point(y,z,.0008,side)),B.map(([z,y],i)=>point(y,z,.0015+H*g(i),side))],'bright',null,null,(rr,c)=>[1,lerp(UPN,skin(B[c][1],Math.min(1.25,B[c][0]+.02),side),turn(c))]);                       // the narrow band that catches the light
  G([B.map((p,i)=>[...p,.0015+H*g(i)]),I.map((p,i)=>[...p,.0015+.75*H*g(i)])],'body',null,null,[.6,.6]);        // and the panel below it
  G([I.map((p,i)=>[...p,.0015+.75*H*g(i)]),I.map(p=>[...p,-.010])],'gloss',null,[-.45,-.89,0]);
  // round the corner: a fold, then the side panel back to the car's flank
  {const ys=[.788,B.at(-1)[1],.714,.65,.58,.52,.455],fz=1.217,ox=[.0008,.0015+H,.0015+.75*H,.013,.013,.013,.013],fold=ys.map((y,i)=>point(y,fz+.0012*i,ox[i],side)),out=ys.map(y=>point(Math.min(.797,y+.012),1.2622,-.0012,side)),mid=ys.map((y,i)=>lerp(fold[i],out[i],.45)),inn=ys.slice(2).map(y=>point(y,1.214,-.012,side));
   grid([fold,mid,out],'body',null,null,(rr,c)=>{const q=[fold,mid,out][rr][c],f=faces([-2.95,q[1],q[2]])||skin(ys[c],1.25,side);return[[.45,.9,1][rr],f]});grid([inn,fold.slice(2)],'gloss',null,[-.45,-.6,-.6*side])}
  // first lip: narrow under the grille, a shelf below the opening, up at the corner
  const M=15,l0=along([[0,.512],[.30,.511],[.52,.509],[.641,.512],[.788,.487],[.973,.460],[1.053,.454],[1.236,.461]],M),l1=along([[0,.500],[.30,.499],[.52,.497],[.645,.490],[.79,.460],[.97,.432],[1.06,.426],[1.25,.440]],M),l2=along([[0,.474],[.30,.474],[.529,.471],[.62,.460],[.76,.423],[.95,.390],[1.098,.380],[1.262,.400]],M),l3=l2.map(([z,y])=>[z,z<.86?y-.004:Math.max(.352,y-.004-(z-.86)*.6)]);
  const k=i=>.30+.70*Math.min(1,Math.max(0,(i-6)/4));
  const lift=i=>Math.min(1,Math.max(0,(i-5)/3)),up=l0.map((p,i)=>{const a=skin(p[1],p[0],side),t=lift(i)*(i>M-4?1-.22*(i-M+4):1),n=a.map((v,k)=>v*(1-t)+[-.60,.77,.2*side][k]*t),q=Math.hypot(...n);return n.map(v=>v/q)});
  grid([l0.map(([z,y])=>point(y,z,.002,side)),l1.map(([z,y],i)=>point(y,z,.005+.030*k(i),side))],'bright',null,null,(rr,c)=>[1,up[c]]);
  G([l1.map((p,i)=>[...p,.005+.030*k(i)]),l2.map((p,i)=>[...p,.004+.022*k(i)])],'lip',null,null,[.5,.5]);
  G([l2.map((p,i)=>[...p,.004+.022*k(i)]),l3.map((p,i)=>[...p,.002+.014*k(i)])],'body',null,null,[.6,.6]);
  // behind it down to the wheel arch. Audi's crease around the arch and the band behind it go on to the lower edge
  {const e=[[.492,.0135],[.440,.035],[.400,.026],[.356,.016]],at=(T,y,o=.0006)=>{const k=T.findIndex(t=>y<=t[0]),[a,b]=k<1?[T[0],T[0]]:[T[k-1],T[k]],t=k<1?0:(y-a[0])/(b[0]-a[0]);return[a[1]+(b[1]-a[1])*t,y,(a[2]+(b[2]-a[2])*t+o)*side]},
    CREASE=[[.356,-2.872,1.286],[.407,-2.871,1.294],[.537,-2.867,1.309],[.65,-2.848,1.318]],EDGE=[[.356,-2.808,1.291],[.401,-2.805,1.299],[.532,-2.799,1.314],[.65,-2.781,1.325]],
    a=e.map(([y,o],i)=>point(y,[1.222,1.25,1.262,1.262][i],o,side)),c=e.map(([y])=>at(CREASE,y)),b=a.map((p,i)=>{const q=lerp(p,c[i],.45);return[q[0],q[1],q[2]+.004*side]}),f=e.map(([y])=>at(EDGE,y));
   grid([a,b,c],'body',null,null,(rr)=>[1,[[-.42,-.04,.90*side],[-.37,-.04,.93*side],[-.345,-.05,.937*side]][rr]]);grid([c,f],'band',null,null,()=>[1,[-.095,-.095,.991*side]]);
   grid([[point(.461,1.236,.002,side),a[0]],[a[1],a[1]]],'body',null,null,()=>[1,[-.42,.3,.86*side]])}
  // slot between the lips, underside
  const d0=l2.filter(p=>p[0]<1.2);G([d0.map(p=>[p[0],p[1]+.012,.0]),d0.map(([z,y])=>[z,Math.min(y-.004,.40),-.026]),d0.map(([z,y])=>[z,Math.min(y-.008,.345+Math.max(0,z-.8)*.06),-.034]),d0.map(([z])=>[z,.325,-.20])],'gloss');
  // second lip: bright edge on top, dark face below
  const e0=along([[0,.419],[.40,.419],[.62,.416],[.79,.409],[.898,.404]],8),e1=along([[0,.404],[.40,.404],[.62,.403],[.79,.400],[.898,.398]],8),e2=along([[0,.346],[.36,.346],[.62,.349],[.80,.360],[.898,.384]],8);
  G([e0.map(p=>[...p,-.010]),e0.map((p,i)=>[...lerp(p,e1[i],.6),.034]),e1.map(p=>[...p,.038])],'edge');G([e1.map(p=>[...p,.038]),e2.map(p=>[...p,.022])],'dark');G([[[...e0.at(-1),-.010],[...e1.at(-1),.038],[...e2.at(-1),.022]],[[.90,.404,-.03],[.90,.398,-.03],[.90,.358,-.03]]],'gloss');}
 const nv=pos.length/3-m.positions.length/3,size=k=>m.subs.find(s=>s.mat===k).indices.length/3;
 return{info:{gone,goneB,made,...count,nv,paintTotal:size(336),plasticTotal:size(337)},positions:Float32Array.from(pos),normals:Float32Array.from(nor),uvs:Float32Array.from(uvs),count:pos.length/3,subs:m.subs.map(s=>({mat:s.mat,indices:Uint32Array.from(s.indices)}))}}

/** the old opening's painted shadow on the paint around it is evened out: the texels, as runs [y, from, to] */
export function shadow(m,grey,region,lift=LIFT){const S=2048,t=[],s=m.subs.find(x=>x.mat===336).indices,runs=[];
 for(let k=0;k<s.length;k+=3){const I=[s[k],s[k+1],s[k+2]];if(!I.every(i=>m.positions[3*i]<-2.62&&Math.abs(m.positions[3*i+2])>.5&&m.positions[3*i+1]>.40&&m.positions[3*i+1]<.80))continue;const mu=Math.floor(Math.min(...I.map(i=>m.uvs[2*i]))),mv=Math.floor(Math.min(...I.map(i=>m.uvs[2*i+1])));for(const i of I)t.push((m.uvs[2*i]-mu)*S,(1-(m.uvs[2*i+1]-mv))*S)}
 const mask=maxFilter(fillTriangles(new Uint8Array(S*S),S,S,t),S,S,3);for(let y=0;y<S;y++)for(let x=0,from=-1;x<=S;x++){const o=y*S+x,on=x<S&&mask[o]&&region[o]===1&&grey[o]<lift;if(on&&from<0)from=x;if(!on&&from>=0){runs.push(y,from,x);from=-1}}return runs}
