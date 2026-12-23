// S line rear (model year 2019) for the A4's 3D model: outlines measured on a photo, [z, y]
export const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export const line=P=>z=>{if(z<=P[0][0])return P[0][1];for(let i=1;i<P.length;i++)if(z<=P[i][0])return P[i-1][1]+(P[i][1]-P[i-1][1])*(z-P[i-1][0])/(P[i][0]-P[i-1][0]);return P.at(-1)[1]};
/** rear surface: x over (y, |z|) */
export function hullR(m){const Y0=.30,H=.01,ny=60,nz=127,g=new Float64Array(ny*nz).fill(NaN);
 for(const s of m.subs)for(let t=0;t<s.indices.length;t+=3){const v=[0,1,2].map(j=>m.positions.subarray(3*s.indices[t+j],3*s.indices[t+j]+3));if(v[0][0]<2.6||v[0][2]<-.3)continue;const [a,b,c]=v,ar=(b[2]-a[2])*(c[1]-a[1])-(b[1]-a[1])*(c[2]-a[2]);if(Math.abs(ar)<1e-9)continue;
  for(let r=Math.max(0,Math.ceil((Math.min(a[1],b[1],c[1])-Y0)/H));r<ny&&Y0+r*H<=Math.max(a[1],b[1],c[1]);r++)for(let k=Math.max(0,Math.ceil(Math.min(a[2],b[2],c[2])/H));k<nz&&k*H<=Math.max(a[2],b[2],c[2]);k++){const y=Y0+r*H,z=k*H,u=((c[2]-z)*(a[1]-y)-(c[1]-y)*(a[2]-z))/ar,w=((a[2]-z)*(b[1]-y)-(a[1]-y)*(b[2]-z))/ar;if(u<-1e-6||w<-1e-6||u+w>1+1e-6)continue;const x=(1-u-w)*a[0]+u*b[0]+w*c[0],o=r*nz+k;if(!(g[o]>=x))g[o]=x}}
 for(let k=0;k<nz;k++){let last=NaN;for(let r=ny-1;r>=0;r--){const o=r*nz+k;if(Number.isNaN(g[o]))g[o]=last-.004;last=g[o]}for(let r=0;r<ny;r++)if(Number.isNaN(g[r*nz+k]))g[r*nz+k]=k?g[r*nz+k-1]-.02:3.4}
 for(let it=0;it<2;it++){const c=Float64Array.from(g);for(let r=0;r<ny;r++)for(let k=0;k<nz;k++){let q=0,w=0;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const e=(a?1:2)*(b?1:2);q+=e*c[Math.max(0,Math.min(ny-1,r+a))*nz+Math.min(nz-1,Math.abs(k+b))];w+=e}g[r*nz+k]=q/w}}
 return(y,z)=>{const r=Math.max(0,Math.min(ny-1.001,(y-Y0)/H)),k=Math.max(0,Math.min(nz-1.001,Math.abs(z)/H)),a=Math.floor(r),b=Math.floor(k),u=r-a,v=k-b,G=(i,j)=>g[i*nz+j];return(G(a,b)*(1-v)+G(a,b+1)*v)*(1-u)+(G(a+1,b)*(1-v)+G(a+1,b+1)*v)*u}}
const along=(p,n)=>{const len=[0];for(let i=1;i<p.length;i++)len.push(len[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));return Array.from({length:n+1},(_,k)=>{const t=len.at(-1)*k/n;let i=1;while(i<p.length-1&&len[i]<t)i++;return lerp(p[i-1],p[i],(t-len[i-1])/(len[i]-len[i-1]||1))})};
/** corners rounded off (Chaikin); closed: a ring */
const round=(p,closed,n=2)=>{for(let k=0;k<n;k++){const o=closed?[]:[p[0]];for(let i=0;i<p.length-(closed?0:1);i++){const a=p[i],b=p[(i+1)%p.length];o.push(lerp(a,b,.25),lerp(a,b,.75))}if(!closed)o.push(p.at(-1));p=o}return p};
const inside=(P,z,y)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++)if((P[i][1]>y)!==(P[j][1]>y)&&z<(P[j][0]-P[i][0])*(y-P[i][1])/(P[j][1]-P[i][1])+P[i][0])c=!c;return c};
const ARC=(z0,y0,rz,ry)=>Array.from({length:9},(_,k)=>{const a=Math.PI/2*k/8;return[z0+rz*Math.sin(a),y0+ry*Math.cos(a)]});
const T1=[[0,.678],[.32,.676],[.617,.673],[.90,.666],...ARC(.985,.560,.125,.103),[1.111,.530],[1.112,.502],[1.112,.476]],T0=[[0,.657],[.32,.655],[.616,.652],[.90,.646],...ARC(.975,.556,.107,.086),[1.083,.530],[1.083,.502],[1.083,.476]];
/** a ring with real round corners: [[z, y, radius]] */
const fillet=(P,n=3)=>{const o=[];P.forEach((p,i)=>{const a=P.at(i-1),b=P[(i+1)%P.length],u=[a[0]-p[0],a[1]-p[1]],v=[b[0]-p[0],b[1]-p[1]],lu=Math.hypot(...u),lv=Math.hypot(...v),r=p[2],s=[p[0]+u[0]/lu*r,p[1]+u[1]/lu*r],e=[p[0]+v[0]/lv*r,p[1]+v[1]/lv*r];for(let k=0;k<=n;k++){const t=k/n;o.push([(1-t)**2*s[0]+2*t*(1-t)*p[0]+t*t*e[0],(1-t)**2*s[1]+2*t*(1-t)*p[1]+t*t*e[1]])}});return o};
// tailpipe trim: level at top and bottom, slanted towards the middle; the frame has the same width all round
const ring=d=>fillet([[.682+d*1.5,.608-d,.022],[1.022-d,.608-d,.034],[1.034-d,.497+d,.026],[.752+d*.45,.497+d,.026]]),PO=ring(0),PI=ring(.0062);
const DIFF=[[-.2,.628],[.51,.626],[.645,.520],[.672,.503],[-.2,.503]],SLOT=[[-.2,.604],[.505,.604],[.612,.522],[-.2,.522]],FINS=[.120,.372],M1=line([[0,.753],[.5,.752],[.872,.747]]),M0=line([[0,.714],[.5,.712],[.75,.706],[.82,.693],[.892,.691]]);
const BOX=[0,.470,1.10,.290];export const SPOTR={AU492:[1545,1342,196,80],AU491:[1442,1342,296,80]};
/** how far the outer end sits lower, so that it looks level from the MMI's cameras, which look down a little */
const LEVEL=.13;
const TONES={black:5,trim:225,pipe:225},toneAt=k=>[1.03+.022*Object.keys(TONES).indexOf(k),.735];
export function rearPicture(w,h){const out=new Uint8Array(w*h),K=4,shade=(z,y)=>{
  if(z>1.015&&y>.712){const k=Object.keys(TONES)[Math.max(0,Math.min(2,Math.floor((z-1.019)/.022)))];return TONES[k]}
  if(y>.69){const px=.030,py=.0125;let d=[9,9];const r=Math.round((y-.70)/py);for(let q=r-1;q<=r+1;q++){const o=q&1?px/2:0,c=Math.round((z-o)/px);for(let e=-1;e<=1;e++){const l=Math.hypot((z-(c+e)*px-o)/px,(y-.70-q*py)/(py*1.16));d=l<d[0]?[l,d[0]]:l<d[1]?[d[0],l]:d}}return 9+42*Math.max(0,1-(d[1]-d[0])/.3)}
  if(inside(PO,z,y))return 4+26*Math.max(0,(z-.80)/.25)*Math.max(0,1-Math.abs(y-.53)/.05);
  if(inside(SLOT,z,y)){for(const f of FINS)if(Math.abs(z-f-(.604-y)*.12)<.012)return 28;return 9+8*(.604-y)/.08}
  if(inside(DIFF,z,y))return (y>.604?58:44)*.62;
  return 20+10*Math.max(0,(y-.50)/.15)};
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){let s=0;for(let a=0;a<K;a++)for(let b=0;b<K;b++)s+=shade(BOX[0]+BOX[2]*(i+(a+.5)/K)/w,BOX[1]+BOX[3]*(1-(j+(b+.5)/K)/h));out[j*w+i]=Math.round(Math.max(0,Math.min(255,s/K/K)))}return out}
/** the trim's tone, dark with the black optic (the tailpipes' stays): see TRIMS in front.mjs */
export const TRIMSR=[[1.041/1.10,0,1.063/1.10,.048/.29]];
/** m: the Exterior mesh (or what front.mjs made of it) */
export function buildRear(m,stock,id){const X=hullR(stock),S=2048,pos=[...m.positions],nor=[...m.normals],uvs=[...m.uvs],subs=m.subs.map(s=>({mat:s.mat,indices:[...s.indices]})),paint=subs.find(s=>s.mat===336).indices,matt=[];let made=0,gone=0;
 for(const s of subs)if(s.mat===337){const k=[];for(let t=0;t<s.indices.length;t+=3){const v=[0,1,2].map(j=>[pos[3*s.indices[t+j]],pos[3*s.indices[t+j]+1],Math.abs(pos[3*s.indices[t+j]+2])]);if(v.every(p=>p[0]>2.9&&p[1]>.485&&p[1]<.66&&p[2]<1.07&&p[0]>X(p[1],p[2])-.03))gone++;else k.push(...s.indices.slice(t,t+3))}s.indices=k}
 const [sx,sy,sw,sh]=SPOTR[id],uvAt=(z,y)=>[(sx+sw*Math.max(.004,Math.min(.996,(z-BOX[0])/BOX[2])))/S,1-(sy+sh*Math.max(.01,Math.min(.99,1-(y-BOX[1])/BOX[3])))/S];
 const point=(z,y,out,side)=>{const e=.02,a=Math.abs(z),gy=(X(y+e,a)-X(y-e,a))/(2*e),gz=(X(y,Math.min(1.255,a+e))-X(y,a-e))/(Math.min(1.255,a+e)-a+e),l=Math.hypot(1,gy,gz);return[[X(y,a)+out/l,y-out*gy/l,(a-out*gz/l)*side],[1/l,-gy/l,-gz/l*side]]};
 const grid=(rows,side,uv,tilt,to=paint)=>{const h=rows.length,w=rows[0].length,at=pos.length/3;rows.forEach((r,j)=>r.forEach(([z,y,o],i)=>{const [p,n]=point(z,y,o,side),q=tilt?tilt(j,i,n):n,l=Math.hypot(...q);pos.push(...p);nor.push(...q.map(v=>v/l));uvs.push(...uv(z,y))}));for(let r=0;r+1<h;r++)for(let c=0;c+1<w;c++){const o=at+r*w+c;to.push(o,o+1,o+w+1,o,o+w+1,o+w);made+=2}};
 const tone=k=>()=>uvAt(...toneAt(k));
 for(const side of [1,-1]){
  const zs=Array.from({length:11},(_,i)=>.886*i/10);{const out=z=>z>.78?.014:.003;grid([zs.map(z=>[z,M1(z),out(z)]),zs.map(z=>[z,M0(z),out(z)])],side,uvAt,null,matt)}                 // honeycomb strip
  const lim=y=>line([[.476,1.083],[.556,1.082],[.60,1.065],[.633,1.03]])(y),top=line(T0.slice(0,12)),ys=[0,.25,.5,.75,1];              // the dark lower part
  grid(ys.map(t=>Array.from({length:14},(_,i)=>{const y0=.476,z=1.076*i/13,yt=top(z);return[Math.min(z,1.076),y0+(yt-y0)*(1-t),.003]})),side,uvAt,(j,i,n)=>[n[0],n[1]-.35,n[2]],matt);
  const a=T1.flatMap((p,i)=>i<3?[p,lerp(p,T1[i+1],.5)]:[p]),b=T0.flatMap((p,i)=>i<3?[p,lerp(p,T0[i+1],.5)]:[p]);grid([a.map(p=>[...p,.004]),a.map((p,i)=>[...lerp(p,b[i],.45),.019])],side,tone('trim'),(j,i,n)=>[n[0]*.7,n[1]+.6,n[2]]);grid([a.map((p,i)=>[...lerp(p,b[i],.45),.019]),b.map(p=>[...p,.007])],side,tone('trim'),(j,i,n)=>[n[0],n[1]-.5,n[2]]);
  const fine=P=>P.flatMap((p,i)=>{const b=P[(i+1)%P.length],l=Math.hypot(b[0]-p[0],b[1]-p[1]),k=i%4===3?2:1;return Array.from({length:k},(_,j)=>lerp(p,b,j/k))}),fo=fine(PO),fi=fine(PI),o=[...fo,fo[0]],q=[...fi,fi[0]];
  // the tailpipe stands straight: its frame does not follow the bumper round the corner, but comes out of it there
  const base=X(.55,.70),up=.14,put=([z,y],out)=>{const back=base-X(.55,z),lift=back*up;return[Math.max(X(y,z)+.004,X(y,z)+lift)+out,y-(back-lift)*LEVEL,z*side]};
  const strip=(A,uvk,n,to=paint)=>{const w=A[0].length,at=pos.length/3;A.forEach((r,j)=>r.forEach((p,k)=>{pos.push(...p);const q=n(j,k),l=Math.hypot(...q);nor.push(...q.map(v=>v/l));uvs.push(...(typeof uvk==='function'?uvk(j,k):uvAt(...toneAt(uvk))))}));for(let r=0;r+1<A.length;r++)for(let c=0;c+1<w;c++){const e=at+r*w+c;to.push(e,e+1,e+w+1,e,e+w+1,e+w);made+=2}};
  const cz=.87,cy=.552,away=(p,k)=>[k,(p[1]-cy)*6,(p[0]-cz)*side*2.4];
  strip([o.map(p=>{const h=put(p,0);return[X(p[1],p[0])-.01,h[1],h[2]]}),o.map(p=>put(p,.004))],'black',()=>[.5,-1,0],matt);                         // its sides
  strip([o.map(p=>put(p,.004)),o.map((p,k)=>put(lerp(p,q[k],.5),.012)),q.map(p=>put(p,.004))],'pipe',(j,k)=>j===1?[1,0,0]:away(o[k],j?-1.4:1.4).map((v,a)=>a?v:Math.abs(v)));
  {const mid=[cz,cy],R=[q,q.map(p=>lerp(p,mid,.6)),q.map(p=>lerp(p,mid,.98))];strip(R.map((r,j)=>r.map(p=>put(p,j?-.004:.003))),(j,k)=>uvAt(...R[j][k]),()=>[1,-.4,0])}
 }
 subs.find(s=>s.mat===337).indices=subs.find(s=>s.mat===337).indices.concat(matt);
 return{info:{made,gone,matt:matt.length/3},positions:Float32Array.from(pos),normals:Float32Array.from(nor),uvs:Float32Array.from(uvs),count:pos.length/3,subs:subs.map(s=>({mat:s.mat,indices:Uint32Array.from(s.indices)}))}}
