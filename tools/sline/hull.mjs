// The front bumper's surface without its old openings: x over (y, |z|). Known where the bumper is smooth, closed over
// the openings like a thin plate.
export function hull(m){const Y0=.30,Z0=-.04,H=.008,ny=81,nz=164,g=new Float64Array(ny*nz).fill(NaN),s=m.subs.flatMap(x=>x.mat===336?[...x.indices]:x.mat===337?[...x.indices].filter((_,i)=>{const t=i-i%3;return[0,1,2].every(j=>m.positions[3*x.indices[t+j]+1]<.52)}):[]),P=i=>m.positions.subarray(3*i,3*i+3);
 for(let t=0;t<s.length;t+=3){const v=[P(s[t]),P(s[t+1]),P(s[t+2])];if(v[0][0]>-2.6||v[0][2]<-.2)continue;const [a,b,c]=v,ar=(b[2]-a[2])*(c[1]-a[1])-(b[1]-a[1])*(c[2]-a[2]);if(Math.abs(ar)<1e-9)continue;
  for(let r=Math.max(0,Math.ceil((Math.min(a[1],b[1],c[1])-Y0)/H));r<ny&&Y0+r*H<=Math.max(a[1],b[1],c[1]);r++)for(let k=Math.max(0,Math.ceil((Math.min(a[2],b[2],c[2])-Z0)/H));k<nz&&Z0+k*H<=Math.max(a[2],b[2],c[2]);k++){const y=Y0+r*H,z=Z0+k*H,u=((c[2]-z)*(a[1]-y)-(c[1]-y)*(a[2]-z))/ar,w=((a[2]-z)*(b[1]-y)-(a[1]-y)*(b[2]-z))/ar;if(u<-1e-6||w<-1e-6||u+w>1+1e-6)continue;const x=(1-u-w)*a[0]+u*b[0]+w*c[0],o=r*nz+k;if(!(g[o]<=x))g[o]=x}}
 // the old opening and its rounded edges are not known
 const known=new Uint8Array(ny*nz);for(let r=0;r<ny;r++)for(let k=0;k<nz;k++){const y=Y0+r*H,z=Z0+k*H,o=r*nz+k,hole=y>.405&&y<.705&&z>.60+(y-.45)*.25&&z<1.262;if(!Number.isNaN(g[o])&&!hole&&y>.40&&!(z<.62&&y>.47))known[o]=1}
 // start: nearest known along z and y, then thin plate
 const x=Float64Array.from(g);for(let o=0;o<x.length;o++)if(!known[o]){let best=1e9,v=-3;const r0=Math.floor(o/nz),k0=o%nz;for(let r=0;r<ny;r+=1)for(let k=0;k<nz;k+=2){const q=r*nz+k;if(known[q]){const d=(r-r0)**2+(k-k0)**2;if(d<best){best=d;v=g[q]}}}x[o]=v}
 const at=(r,k)=>x[Math.max(0,Math.min(ny-1,r))*nz+Math.max(0,Math.min(nz-1,k))];
 for(let it=0;it<1500;it++)for(let r=0;r<ny;r++)for(let k=0;k<nz;k++){const o=r*nz+k;if(!known[o])x[o]=(at(r-1,k)+at(r+1,k)+at(r,k-1)+at(r,k+1))/4}
 for(let it=0;it<6000;it++)for(let r=0;r<ny;r++)for(let k=0;k<nz;k++){const o=r*nz+k;if(known[o])continue;const v=(8*(at(r-1,k)+at(r+1,k)+at(r,k-1)+at(r,k+1))-2*(at(r-1,k-1)+at(r-1,k+1)+at(r+1,k-1)+at(r+1,k+1))-(at(r-2,k)+at(r+2,k)+at(r,k-2)+at(r,k+2)))/20;x[o]=v}
 for(let it=0;it<3;it++){const c=Float64Array.from(x);for(let r=0;r<ny;r++)for(let k=0;k<nz;k++){let q=0,w=0;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const e=(a?1:2)*(b?1:2);q+=e*c[Math.max(0,Math.min(ny-1,r+a))*nz+Math.max(0,Math.min(nz-1,k+b))];w+=e}x[r*nz+k]=q/w}}
 return(y,z)=>{const r=Math.max(0,Math.min(ny-1.001,(y-Y0)/H)),k=Math.max(0,Math.min(nz-1.001,(z-Z0)/H)),a=Math.floor(r),b=Math.floor(k),u=r-a,v=k-b;return(at(a,b)*(1-v)+at(a,b+1)*v)*(1-u)+(at(a+1,b)*(1-v)+at(a+1,b+1)*v)*u}}
