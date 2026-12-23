// The RS 4's front and rear (B9, 2018) for the A4's 3D model: honeycomb grille, intakes, blade, diffuser, oval tailpipes.
// Outlines measured on photos, [z, y], in the model's units. The body gets wider afterwards, see widen in web/js/bumpers.js.
import {hull} from './hull.mjs';
import {hullR} from './sline_rear.mjs';
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),S=2048;
const line=P=>z=>{if(z<=P[0][0])return P[0][1];for(let i=1;i<P.length;i++)if(z<=P[i][0])return P[i-1][1]+(P[i][1]-P[i-1][1])*(z-P[i-1][0])/(P[i][0]-P[i-1][0]);return P.at(-1)[1]};
const along=(p,n)=>{const len=[0];for(let i=1;i<p.length;i++)len.push(len[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));return Array.from({length:n+1},(_,k)=>{const t=len.at(-1)*k/n;let i=1;while(i<p.length-1&&len[i]<t)i++;return lerp(p[i-1],p[i],(t-len[i-1])/(len[i]-len[i-1]||1))})};
const inside=(P,z,y)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++)if((P[i][1]>y)!==(P[j][1]>y)&&z<(P[j][0]-P[i][0])*(y-P[i][1])/(P[j][1]-P[i][1])+P[i][0])c=!c;return c};
// ---- outlines
const FO=[[0,1.068],[.30,1.068],[.525,1.068],[.548,1.062],[.685,.925],[.694,.905],[.690,.885],[.565,.512],[.548,.486],[.515,.475],[.25,.476],[0,.477]];
const FI=[[0,1.052],[.30,1.051],[.510,1.050],[.528,1.045],[.658,.920],[.667,.903],[.663,.885],[.540,.556],[.528,.535],[.503,.526],[.25,.524],[0,.523]];
const ITOP=[[.891,.682],[1.04,.707],[1.190,.735]],IIN=[[.811,.501],[.841,.568],[.865,.630],[.891,.682]],IBOT=[[.811,.501],[.934,.452],[1.155,.451],[1.196,.477]];
const SLOT=[[.836,.667],[.743,.630],[.691,.520],[.762,.525]];                                // top out, top in, bottom in, bottom out
const BT=[[0,.470],[.30,.470],[.523,.470],[.66,.482],[.807,.496],[.870,.473],[.934,.452],[1.05,.451],[1.155,.451],[1.196,.477]],BB=[[0,.447],[.30,.447],[.523,.446],[.66,.414],[.797,.384],[.880,.382],[.995,.383],[1.08,.385],[1.166,.402],[1.226,.471]];
const CT=[[.55,.474],[.585,.58],[.62,.675],[.86,.716],[1.04,.744],[1.19,.766],[1.243,.772]];  // up to where the old bumper goes
export const BOXG=[0,.50,.68,.57],BOXI=[.80,.44,.462,.31],BOXR=[0,.450,1.18,.312];
export const PLACE={AU492:{g:[1312,1336,126,104],i:[1441,1336,99,104],r:[1545,1342,196,80]},AU491:{g:[1071,1263,180,168],i:[1256,1263,180,168],r:[1442,1342,296,80]}};
const hexa=(z,y,px,py,y0=0)=>{let d=[9,9];const r=Math.round((y-y0)/py);for(let q=r-1;q<=r+1;q++){const o=q&1?px/2:0,c=Math.round((z-o)/px);for(let e=-1;e<=1;e++){const l=Math.hypot((z-(c+e)*px-o)/px,(y-y0-q*py)/(py*1.16));d=l<d[0]?[l,d[0]]:l<d[1]?[d[0],l]:d}}return d[1]-d[0]};
const TONES={black:4,gloss:12,dark:30,ring:70};
/** which: g grille, i intake, r rear; grey w x h */
export function picture(which,w,h){const B={g:BOXG,i:BOXI,r:BOXR}[which],out=new Uint8Array(w*h),K=4;
 const intake=[...IBOT,...ITOP.slice().reverse(),...IIN.slice(1,-1).reverse()];
 const shade={
  g(z,y){if(z>.60&&y>1.0){return TONES[Object.keys(TONES)[Math.max(0,Math.min(3,Math.floor((z-.60)/.02)))]]}
   const e=hexa(z,y,.107,.0405,.9),wall=Math.max(0,1-e/.17),lit=.55+.45*Math.max(0,Math.min(1,(y-.5)/.55));return 7+88*wall*lit+7*Math.max(0,e-.5)},
  i(z,y){if(z>1.215)return 5+26*(((y-.44)/.052%1)<.16);
   const lamp=Math.hypot((z-1.075)/1.05,y-.600),bowl=[[.985,.665],[1.16,.690],[1.165,.545],[.965,.530]];
   if(inside(bowl,z,y)){if(lamp<.034){const g=Math.hypot(z-1.068,y-.612);return g<.012?95:14+24*(lamp/.034)}if(lamp<.045)return 4;return 11+16*Math.max(0,1-Math.abs(y-(.548+.12*Math.max(0,1.05-z)))/.006)}
   const e=hexa(z,y,.066,.0335,.44),wall=Math.max(0,1-e/.20);return 7+78*wall},
  r(z,y){if(y>.70&&z>1.10)return TONES[Object.keys(TONES)[Math.max(0,Math.min(3,Math.floor((z-1.10)/.02)))]];
   if(z>1.075-(.70-y)*-.30&&y<.70)return 6+10*(((y-.45)/.045%1)<.14);                              // air slot at the side
   if(y>.655)return 11+10*Math.max(0,1-Math.abs(y-.690)/.02);
   for(const [a,k] of [[.418,.01],[.655,.012]])if(Math.abs(z-a-(.62-y)*.05)<k&&y<.625)return 34;     // upright walls
   if(z<.41){if(Math.abs(y-.545)<.007)return 62;if(y<.545&&y>.50)return 17;return 7+9*Math.max(0,(y-.57)/.06)}
   return z<.65?12+10*Math.max(0,1-(z-.42)/.1):8}}[which];
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){let s=0;for(let a=0;a<K;a++)for(let b=0;b<K;b++)s+=shade(B[0]+B[2]*(i+(a+.5)/K)/w,B[1]+B[3]*(1-(j+(b+.5)/K)/h));out[j*w+i]=Math.round(Math.max(0,Math.min(255,s/K/K)))}return out}

/** a strip of the paint's brightnesses, dark to bright: the new panels take the tone of the metal next to them */
export const RAMP={AU492:[1010,1312,200,12],AU491:[940,1272,120,12]},SHADES=[30,130];
export const ramp=(w,h)=>Uint8Array.from({length:w*h},(_,i)=>Math.round(SHADES[0]+(SHADES[1]-SHADES[0])*Math.max(0,Math.min(1,((i%w)-3)/(w-7)))));
/** m: the mesh to change (E, or with fewer triangles), E: Audi's */
export function build(m,atlas,region,id,E=m){const X=hull(E),XR=hullR(E),pos=[...m.positions],nor=[...m.normals],uvs=[...m.uvs],subs=m.subs.map(s=>({mat:s.mat,indices:[...s.indices]})),sub=m=>subs.find(s=>s.mat===m);
 const P=i=>[pos[3*i],pos[3*i+1],pos[3*i+2]],drop=(m,f)=>{const s=sub(m),k=[];for(let t=0;t<s.indices.length;t+=3){const v=[0,1,2].map(j=>P(s.indices[t+j]));if(!v.every(p=>f(p[0],p[1],Math.abs(p[2]))))k.push(...s.indices.slice(t,t+3))}s.indices=k};
 // ---- texels and pictures
 const texel=(mat,want,reg,f=()=>true)=>{let best=1e9,uv=[0,0];for(const i of new Set(E.subs.find(s=>s.mat===mat).indices)){if(!f(...E.positions.subarray(3*i,3*i+3)))continue;const x=Math.floor((((E.uvs[2*i]%1)+1)%1)*S),y=Math.floor((((1-E.uvs[2*i+1])%1+1)%1)*S);if(x<4||y<4||x>S-5||y>S-5)continue;let e=0;for(let a=-3;a<=3;a+=3)for(let b=-3;b<=3;b+=3){const o=(y+a)*S+x+b;e+=Math.abs(atlas[o]-want)+(reg&&region[o]!==1?99:0)}if(e<best){best=e;uv=[E.uvs[2*i],E.uvs[2*i+1]]}}return uv};
 const pic=(k,B)=>(z,y)=>{const [a,b,w,h]=PLACE[id][k];return[(a+w*Math.max(.006,Math.min(.994,(z-B[0])/B[2])))/S,1-(b+h*Math.max(.008,Math.min(.992,1-(y-B[1])/B[3])))/S]},pG=pic('g',BOXG),pI=pic('i',BOXI),pR=pic('r',BOXR),tone=k=>pG(.61+.02*Object.keys(TONES).indexOf(k),1.035);
 const UV={alu:texel(335,235,false,x=>x<-3.38),black:tone('black'),gloss:tone('gloss'),dark:tone('dark'),ring:tone('ring')};
 // the metal's tone near a point: the middle one of the nearest untouched points
 const near=[...new Set(E.subs.find(s=>s.mat===336).indices)].filter(i=>{const x=E.positions[3*i],y=E.positions[3*i+1],z=Math.abs(E.positions[3*i+2]);return y<1&&(x<-2.7&&(y>.77||z>1.25||z<.6&&y>.47)||x>2.7&&y>.745)&&y>.45}).map(i=>{const x=Math.floor((((E.uvs[2*i]%1)+1)%1)*S),y=Math.floor((((1-E.uvs[2*i+1])%1+1)%1)*S),t=[];for(let a=-6;a<=6;a+=3)for(let b=-6;b<=6;b+=3){const o=Math.max(0,Math.min(S-1,y+a))*S+Math.max(0,Math.min(S-1,x+b));if(region[o]===1)t.push(atlas[o])}t.sort((p,q)=>p-q);return[E.positions[3*i]<0,Math.abs(E.positions[3*i+2]),E.positions[3*i+1],t.length?t[t.length>>1]:0]}).filter(p=>p[3]>25);
 const tones=front=>{const P=near.filter(p=>p[0]===front);return(z,y)=>{const o=P.map(p=>[Math.hypot(p[1]-z,p[2]-y),p[3]]).sort((a,b)=>a[0]-b[0]).slice(0,9);let q=0,w=0;for(const [d,t] of o){const k=1/(d+.03)**2;q+=t*k;w+=k}return q/w}},toneF=tones(true),toneR=tones(false),[ax,ay,aw,ah]=RAMP[id];
 const shade=(t)=>[(ax+3.5+(aw-7)*Math.max(0,Math.min(1,(t-SHADES[0])/(SHADES[1]-SHADES[0]))))/S,1-(ay+ah/2)/S],skinF=rows=>(r,c)=>shade(toneF(rows[r][c][0],rows[r][c][1])),skinR=rows=>(r,c)=>shade(toneR(rows[r][c][0],rows[r][c][1]));
 // ---- mesh pieces: rows of points [x,y,z]; normals from the shape, or given
 const grid=(rows,{uv,mat=336,n,back=false})=>{const h=rows.length,w=rows[0].length,at=pos.length/3,Q=(r,c)=>rows[Math.max(0,Math.min(h-1,r))][Math.max(0,Math.min(w-1,c))],dir=back?1:-1;
  for(let r=0;r<h;r++)for(let c=0;c<w;c++){let v;if(n)v=typeof n==='function'?n(r,c):n;else{const u=Q(r,c+1).map((q,i)=>q-Q(r,c-1)[i]),q=Q(r+1,c).map((q,i)=>q-Q(r-1,c)[i]);v=[u[1]*q[2]-u[2]*q[1],u[2]*q[0]-u[0]*q[2],u[0]*q[1]-u[1]*q[0]];if(v[0]*dir<0)v=v.map(x=>-x)}const l=Math.hypot(...v)||1;pos.push(...Q(r,c));nor.push(...v.map(x=>x/l));uvs.push(...(typeof uv==='function'?uv(r,c):uv))}
  const I=sub(mat).indices;for(let r=0;r+1<h;r++)for(let c=0;c+1<w;c++){const o=at+r*w+c;I.push(o,o+1,o+w+1,o,o+w+1,o+w)}};
 const cut=(mats,polys,front)=>{const X0=front?-2.6:2.6;for(const mat of mats){const s=sub(mat),keep=[],add=v=>{pos.push(...v.slice(0,3));nor.push(...v.slice(3,6));uvs.push(...v.slice(6,8));return pos.length/3-1},vert=i=>[...P(i),nor[3*i],nor[3*i+1],nor[3*i+2],uvs[2*i],uvs[2*i+1]];
  for(let t=0;t<s.indices.length;t+=3){const I=s.indices.slice(t,t+3),V=I.map(vert);if(V.some(v=>front?v[0]>X0:v[0]<X0)||V.every(v=>v[1]>.82)){keep.push(...I);continue}
   let parts=[V],hit=false;const area=v=>{let a=0;for(let k=1;k+1<v.length;k++)a+=Math.abs((v[k][1]-v[0][1])*(v[k+1][2]-v[0][2])-(v[k][2]-v[0][2])*(v[k+1][1]-v[0][1]));return a};
   for(const side of [1,-1])for(const G of polys){const next=[];for(const q of parts){const outside=[];let ins=q;for(let e=0;e<G.length&&ins.length;e++){const a=G[e],b=G[(e+1)%G.length],f=v=>(b[0]-a[0])*(v[1]-a[1])-(b[1]-a[1])*(v[2]*side-a[0]),I2=[],O=[];for(let k=0;k<ins.length;k++){const p=ins[k],n=ins[(k+1)%ins.length],fp=f(p),fn=f(n);(fp>=0?I2:O).push(p);if(fp>=0!==fn>=0){const x=lerp(p,n,fp/(fp-fn));I2.push(x);O.push(x)}}if(O.length>2)outside.push(O);ins=I2.length>2?I2:[]}if(ins.length&&area(ins)>1e-7){hit=true;next.push(...outside.filter(o=>area(o)>2e-6))}else next.push(q)}parts=next}
   if(!hit){keep.push(...I);continue}for(const q of parts){const k=q.map(add);for(let j=1;j+1<k.length;j++)keep.push(k[0],k[j],k[j+1])}}s.indices=keep}};
 // points on the bumper, out in front of it
 const pf=([z,y],out,side)=>{const e=.02,a=Math.min(1.262,z),Y=Math.max(.435,y),gy=(X(Y+e,a)-X(Y-e,a))/(2*e),gz=(X(Y,Math.min(1.262,a+e))-X(Y,a-e))/(Math.min(1.262,a+e)-a+e),l=Math.hypot(1,gy,gz);return[X(Y,a)-out/l+(Y-y)*-.10,y+(y<.435?0:out*gy/l),(z+out*gz/l)*side]};
 const nf=([z,y],side)=>{const a=pf([z,y],0,side),b=pf([z,y],.05,side);return b.map((v,i)=>v-a[i])};
 const pr=([z,y],out,side)=>{const e=.02,gy=(XR(y+e,z)-XR(y-e,z))/(2*e),gz=(XR(y,Math.min(1.255,z+e))-XR(y,z-e))/(Math.min(1.255,z+e)-z+e),l=Math.hypot(1,gy,gz);return[XR(y,z)+out/l,y-out*gy/l,(z-out*gz/l)*side]};
 const nr=([z,y],side)=>{const a=pr([z,y],0,side),b=pr([z,y],.05,side);return b.map((v,i)=>v-a[i])};
 {
  drop(335,(x,y,z)=>x<-3.38&&!(z<.23&&y>.86&&y<1.04));drop(337,(x,y,z)=>x<-3.2&&y>.5&&y<1.09&&z<.67);
  const convex=[[[.55,.40],[1.243,.40],[1.243,.772],[1.19,.766],[1.04,.744],[.86,.716],[.62,.675],[.585,.58],[.55,.474]],[[-.02,.27],[.55,.27],[.55,.474],[-.02,.474]],[[.55,.27],[1.34,.27],[1.34,.455],[.55,.455]]];
  cut([336,337],convex,true);
  drop(336,(x,y,z)=>x<-2.7&&z>.54&&z<1.262&&y>.40&&y<.76&&x>X(y,Math.min(1.25,z))+.006);drop(337,(x,y,z)=>x<-2.7&&z<1.262&&y>.28&&y<.76&&!(z<.6&&y>.5));
  // grille: flat behind the frame, the pattern painted on
  const gx=line([[.47,-3.512],[.60,-3.505],[.80,-3.500],[.90,-3.482],[1.0,-3.455],[1.07,-3.428]]),fx=(z,y)=>Math.min(gx(y)+.12*Math.max(0,z-.45)**1.5,y<.93&&z>.5?X(Math.max(.44,y),z)-.012:9);
  const hw=line([[.52,.530],[.556,.568],[.885,.686],[.903,.689],[.92,.682],[1.045,.556],[1.055,.535]]),ys=[.52,.60,.70,.80,.89,.97,1.055];
  grid(ys.map(y=>[-1,-.5,0,.5,1].map(t=>[fx(Math.abs(t)*hw(y),y)+.034,y,t*hw(y)])),{uv:(r,c)=>pG(Math.abs([-1,-.5,0,.5,1][c])*hw(ys[r]),ys[r]),n:[-.93,-.36,0]});
  for(const side of [1,-1]){const G=(rows,o)=>grid(rows.map(r=>r.map(([z,y,k])=>pf([z,y],k,side))),o),soft=rows=>(r,c)=>nf(rows[r][c],side);
   const fr=(L,d)=>L.map(([z,y])=>[fx(z,y)+d,y,z*side]),nb=(k,f)=>(r,c)=>{const a=FO[c],b=FI[c],d=[a[1]-b[1],(a[0]-b[0])*side],l=Math.hypot(...d);return[-1,f*d[0]/l+.22,f*d[1]/l]};
   grid([fr(FO,.055),fr(FO,-.004)],{uv:UV.alu,mat:335,n:nb(0,1.6)});grid([fr(FO,-.004),fr(FI,-.010)],{uv:UV.alu,mat:335,n:nb(0,.25)});grid([fr(FI,-.010),fr(FI,.040)],{uv:UV.black,n:[-.8,-.6,0]});
   // the painted panels around intake and slot
   const panel=(a,b,m)=>{const n=a.length,rows=Array.from({length:m+1},(_,k)=>a.map((p,i)=>[...lerp(p,b[i],k/m),.0015]));G(rows,{uv:skinF(rows),n:soft(rows)})};
   panel(CT.slice(2),[[.836,.667],[.891,.682],[1.04,.707],[1.190,.735],[1.243,.741]],1);                                  // above both
   panel([CT[0],CT[1],CT[2]],[SLOT[2],lerp(SLOT[2],SLOT[1],.55),SLOT[1]],1);panel([CT[2],CT[2]],[SLOT[1],SLOT[0]],1);        // inside of the slot
   panel([SLOT[3],lerp(SLOT[3],SLOT[0],.5),SLOT[0]],[IIN[0],lerp(IIN[1],IIN[2],.4),IIN[3]],1);                                // between slot and intake
   panel([CT[0],SLOT[2],SLOT[3],IIN[0]],[[.55,.470],[.68,.482],[.76,.490],[.809,.494]],1);                                   // below the slot
   // openings: a little behind, with walls
   const deep=.030,open=(loop,uv)=>{const L=[...loop,loop[0]];G([L.map(p=>[...p,.0015]),L.map(p=>[...p,-deep])],{uv:UV.gloss,n:[-.6,-.75,0]})};
   const zz=Array.from({length:9},(_,i)=>i/8),top=line([[.811,.501],...IIN.slice(1),...ITOP.slice(1),[1.197,.736]]),bot=line(IBOT),iz=zz.map(t=>.811+(1.196-.811)*t),rows=[0,.5,1].map(t=>iz.map(z=>[z,top(z)+(bot(z)-top(z))*t,-deep]));
   G(rows,{uv:(r,c)=>pI(...rows[r][c]),n:[-.90,-.40,.15*side]});open([...IBOT,...ITOP.slice().reverse(),...IIN.slice(1,-1).reverse()]);
   {const q=[[SLOT[1],SLOT[0]],[SLOT[2],SLOT[3]]].map(r=>r.map(p=>[...p,-deep]));G(q,{uv:UV.black,n:[-.6,-.75,0]});open(SLOT)}
   {const q=[.741,.65,.56,.471].map((y,i)=>[[1.214+.004*i,y,-.02],[1.243,y,-.004]]);G(q,{uv:(r,c)=>pI(1.232+.02*c,q[r][c][1]),n:[-.8,-.3,.5*side]})}
   // blade: upright at the outside, running in below the intake to the middle
   const up=[[1.217,.741],[1.220,.65],[1.223,.56],[1.226,.471]],ui=[[1.191,.737],[1.193,.65],[1.195,.56],[1.196,.477]];
   const bl=(a,b,h)=>{const m=a.map((p,i)=>lerp(p,b[i],.5));G([a.map(p=>[...p,-.012]),a.map(p=>[...p,h]),b.map(p=>[...p,h*.8]),b.map(p=>[...p,-.02])],{uv:UV.alu,mat:335,n:(r,c)=>{const n=nf(m[c],side),d=[a[c][1]-b[c][1],(a[c][0]-b[c][0])*side],l=Math.hypot(...d),f=[.9,.25,-.1,-.9][r]*.05;return[n[0],n[1]+f*d[0]/l+.012,n[2]+f*d[1]/l]}})};
   bl(up,ui,.014);
   {const h=i=>i<3?.012:.018,n=BT.length;G([BT.map(p=>[...p,-.015]),BT.map((p,i)=>[...p,h(i)*.6]),BB.map((p,i)=>[...p,h(i)+.006])],{uv:UV.alu,mat:335,n:(r,c)=>{const q=nf(lerp(BT[c],BB[c],.5),side);return[q[0],q[1]+[.05,.028,.004][r],q[2]]}});
    G([BB.map((p,i)=>[...p,h(i)+.006]),BB.map(p=>[...p,-.012])],{uv:UV.gloss,n:[-.5,-.86,0]})}
   // middle: air duct and black lip
   const dz=[0,.26,.523,.66,.80],dt=line(BB),dl=line([[0,.389],[.523,.383],[.80,.352]]);
   G([dz.map(z=>[z,dt(z),-.012]),dz.map(z=>[z,dl(z),-.030])],{uv:UV.black,n:[-.8,-.6,0]});
   G([dz.map(z=>[z,dl(z),-.030]),dz.map(z=>[z,dl(z)-.001,z>.7?.022:.034]),dz.map(z=>[z,dl(z)-(z>.7?.010:.026),z>.7?.024:.040]),dz.map(z=>[z,dl(z)-(z>.7?.024:.046),.012]),dz.map(z=>[z,.315,-.10])],{uv:(r)=>r<2?UV.dark:UV.gloss,n:r=>[[-.3,.95,0],[-.55,.83,0],[-.95,-.3,0],[-.5,-.86,0],[-.2,-.98,0]][r]});
   // painted corner below the blade, back to the wheel arch
   const cz=[[.80,.383],[.88,.382],[.995,.383],[1.08,.385],[1.166,.402],[1.226,.471]],c1=[[.80,.350],[.885,.348],[1.0,.348],[1.09,.352],[1.19,.368],[1.262,.440]],c2=[[.80,.326],[.885,.320],[1.0,.314],[1.10,.310],[1.20,.310],[1.262,.330]];
   {const R=[cz.map(p=>[...p,.012]),c1.map(p=>[...p,.024]),c2.map(p=>[...p,.006])];G(R,{uv:(r,c)=>shade(toneF(1.26,.5)-6*r),n:(r,c)=>{const n=nf(R[r][c],side);return[n[0],n[1]+[.03,.0,-.02][r],n[2]]}})}
   {const up2=[.772,.741,.65,.56,.471];
    grid([up2.map(y=>pf([1.243,y],.0015,side)),up2.map(y=>pf([1.262,y],.0015,side))],{uv:(r,c)=>shade(toneF(1.26,up2[c])),n:(r,c)=>nf([1.25,up2[c]],side)});
    const yy=[.474,.440,.385,.330],f=yy.map((y,i)=>pf([1.262,y],[.0015,.024,.018,.006][i],side)),edge=line([[.304,1.218],[.32,1.240],[.401,1.300],[.474,1.309],[.532,1.314]]),g=yy.map(y=>[-2.801,y,(edge(y)+.001)*side]),m=yy.map((y,i)=>{const q=lerp(f[i],g[i],.45);q[2]+=.012*side;return q});grid([f,m,g],{uv:()=>shade(toneF(1.27,.5)-5),n:(r,c)=>[[-.45,-.25,-.05][r],c>1?-.15:0,side]})}
  }}
 {
  drop(335,(x,y,z)=>x>2.9&&z>.35&&y<1.25);                                                      // the A4 badge
  {const s=sub(336),k=[];for(let t=0;t<s.indices.length;t+=3){const I=s.indices.slice(t,t+3);if(!I.every(i=>{const u=((uvs[2*i]%1)+1)%1*1500,v=(((1-uvs[2*i+1])%1)+1)%1*1500;return pos[3*i]>2.9&&u>1208&&u<1310&&v>1246&&v<1308}))k.push(...I)}s.indices=k}     // the sedan has it in the paint, with its own place in the texture
  drop(339,(x,y)=>x>2.9&&y<.8);drop(338,x=>x>2.9);
  drop(337,(x,y,z)=>x>2.9&&y>.485&&y<.66&&z<1.07&&x>XR(y,z)-.03);
  cut([336,337],[[[-.02,.40],[.645,.40],[.645,.709],[-.02,.712]],[[.645,.40],[1.06,.40],[1.06,.737],[.751,.752],[.70,.732],[.645,.709]],[[1.06,.500],[1.150,.495],[1.105,.713],[1.06,.737]],[[1.11,.69],[1.20,.675],[1.20,.756],[1.06,.756],[1.06,.737]]],false);
  const refl=(()=>{const s=E.subs.find(s=>s.mat===339).indices,o=[];for(const i of s){const [x,y,z]=E.positions.subarray(3*i,3*i+3);if(x>2.9&&y<.8&&z>0)o.push([z,y,E.uvs[2*i],E.uvs[2*i+1]])}const f=(g)=>o.reduce((q,p)=>g(p)>g(q)?p:q);return[f(p=>p[1]*3-p[0]),f(p=>p[1]*3+p[0]),f(p=>-p[1]*3-p[0]),f(p=>-p[1]*3+p[0])].map(p=>[p[2],p[3]])})();
  const TP=line([[0,.712],[.645,.709],[.700,.732],[.751,.752],[1.095,.730],[1.120,.700]]),TU=[[0,.657],[.32,.655],[.615,.652],[.657,.662],[.705,.687],[.750,.709],[.795,.716],[.880,.713],[.965,.707],[1.005,.697],[1.035,.672],[1.052,.625],[1.090,.507]],TL=[[0,.638],[.32,.636],[.618,.632],[.666,.641],[.712,.666],[.757,.689],[.797,.697],[.880,.694],[.955,.688],[.985,.679],[1.008,.657],[1.026,.615],[1.060,.507]];
  for(const side of [1,-1]){const G=(rows,o)=>grid(rows.map(r=>r.map(([z,y,k])=>pr([z,y],k,side))),{back:true,...o});
   const zs=[0,.22,.42,.62,.66,.70,.751,.86,.98,1.06,1.105,1.150],end=line([[0,.462],[1.06,.462],[1.075,.500],[1.150,.495]]),lim=z=>z>1.105?.713-(z-1.105)*4.2:TP(z),rows=[0,.18,.36,.68,1].map(t=>zs.map(z=>[z,lim(z)+(end(z)-lim(z))*t,.004]));
   G(rows,{uv:(r,c)=>pR(rows[r][c][0],rows[r][c][1]),n:(r,c)=>{const q=nr(rows[r][c],side);return[q[0],q[1]-.012,q[2]]}});
   const raise=[.004,.022,.020,.006];G([TU.map(p=>[...p,.004]),TU.map((p,i)=>[...lerp(p,TL[i],.3),.022]),TL.map((p,i)=>[...lerp(TU[i],p,.75),.021]),TL.map(p=>[...p,.005])],{uv:UV.alu,mat:335,n:(r,c)=>{const q=nr(TU[c],side),d=[TU[c][1]-TL[c][1],(TU[c][0]-TL[c][0])*side],l=Math.hypot(...d),f=[.06,.03,-.02,-.05][r];return[q[0],q[1]+f*d[0]/l,q[2]+f*d[1]/l]}});
   // reflectors above
   {const a=[[.755,.754],[.824,.774],[.93,.773],[1.03,.767],[1.072,.753]],b=[[.755,.747],[.824,.745],[.93,.740],[1.03,.734],[1.092,.726]];G([a.map(p=>[...p,.011]),b.map(p=>[...p,.011])],{mat:339,uv:(r,c)=>{const t=c/4;return lerp(lerp(refl[0],refl[1],t),lerp(refl[2],refl[3],t),r)},n:(r,c)=>nr(a[c],side)})}
   {const q=[[[1.055,.757],[1.12,.757],[1.203,.757]],[[1.085,.722],[1.14,.718],[1.203,.715]],[[1.110,.688],[1.155,.676],[1.203,.668]],[[1.126,.640],[1.160,.636],[1.203,.634]]].map((r,j)=>r.map(p=>[...p,[.0015,.0015,.004,-.006][j]]));G(q,{uv:skinR(q),n:(r,c)=>nr(q[r][c],side)})}
   // oval tailpipe: stands straight
   const N=24,c0=[.875,.553],el=(rx,ry,dx)=>Array.from({length:N+1},(_,k)=>{const a=2*Math.PI*k/N,z=c0[0]+rx*Math.cos(a),y=c0[1]+ry*Math.sin(a)+.05*(z-c0[0])*0;return[dx(z,y),y,z*side]}),top=z=>Math.max(...[.48,.52,.56,.60,.64].map(y=>XR(y,z))),b0=top(.753)+.016,b1=top(.997)+.034,face=z=>b0+(b1-b0)*(z-.753)/.244,w=(k,f)=>[f,Math.sin(2*Math.PI*k/N),Math.cos(2*Math.PI*k/N)*side];
   grid([el(.122,.086,(z,y)=>XR(Math.max(.48,y),z)-.03),el(.122,.086,z=>face(z)-.006)],{uv:UV.dark,n:(r,k)=>w(k,.2),back:true});
   grid([el(.122,.086,z=>face(z)-.006),el(.117,.081,z=>face(z)+.002),el(.108,.073,z=>face(z)-.004)],{uv:UV.ring,n:(r,k)=>w(k,[1,2.5,2][r]*(r===2?1:1)).map((v,i)=>r===2&&i?-v:v),back:true});
   grid([el(.108,.073,z=>face(z)-.004),el(.095,.062,z=>face(z)-.07),el(.002,.002,z=>face(z)-.075)],{uv:UV.black,n:[.8,-.6,0],back:true});
  }}
 const n=pos.length/3;
 return{positions:Float32Array.from(pos),normals:Float32Array.from(nor),uvs:Float32Array.from(uvs),count:n,subs:subs.map(s=>({mat:s.mat,indices:Uint32Array.from(s.indices)}))}}
