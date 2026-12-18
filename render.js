function unpack(bytes) {
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 let k=0
 return items.map((it,idx)=>{
  const nv=d.getUint32(k,true),nt=d.getUint32(k+4,true);k+=8
  let v=new Float32Array(nv*3),faces=new Uint32Array(nt*3)
  const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
  for(let i=0;i<v.length;i++){
   const c=i%3,x=(d.getInt16(k,true)+[5750,-3683,1243][c])/1000;k+=2
   v[i]=x;lo[c]=Math.min(lo[c],x);hi[c]=Math.max(hi[c],x)
  }
  for(let i=0;i<faces.length;i++){faces[i]=3*d.getUint32(k,true);k+=4}
  const col=bytes.subarray(k,k+faces.length);k+=faces.length
  return {v,faces,col,lo,hi,idx,l:it[0],step:info[it[0]][1],p:new Float32Array(v.length)}
 })
}
const roof=[3,4,5,6,7,9,10,11,37,38,39,40,43,71,73,104,127,131,132]
function pickSet(o,opt){
 if(opt.id!=null)return o.idx===opt.id
 if(opt.layer)return o.l===opt.layer
 if(opt.only)return o.step===opt.stage
 if(opt.stage!=null&&o.step>opt.stage)return false
 if(opt.cut&&roof.includes(o.l)&&o.step!==opt.stage)return false
 if(opt.interior&&[18,20,23,24,25,29,30,33].includes(o.l))return false
 if(opt.steel&&![3,4,5,6,7,9,10,11,14].includes(o.l))return false
 return true
}
function raster(all,w,h,opt={}){
 const data=all.filter(o=>pickSet(o,opt)),a=opt.az*Math.PI/180,e=opt.el*Math.PI/180
 const ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e)
 let xl=Infinity,xh=-Infinity,yl=Infinity,yh=-Infinity
 for(const o of data){
  const {v,p,step}=o
  for(let j=0;j<v.length;j+=3){
   let x=v[j],y=v[j+1],z=v[j+2]+(opt.explode?([18,20,23,24,25,29,30,33].includes(o.l)?0:([53,52,14,11,46,47,49].includes(o.l)?2:([3,4,5,6,7,9,10].includes(o.l)?7:([37,38,39,40,43,104].includes(o.l)?11:([71,73,127,131,132].includes(o.l)?4.5:1))))):0)
   let u=-ca*x+sa*y,q=sa*x+ca*y,r=q*se-z*ce
   p[j]=u;p[j+1]=r;p[j+2]=q*ce+z*se
   if(u<xl)xl=u;if(u>xh)xh=u;if(r<yl)yl=r;if(r>yh)yh=r
  }
 }
 const scale=Math.min(w/(xh-xl),h/(yh-yl))*(opt.zoom||1)*.91
 const ox=w/2-(xl+xh)*scale/2+(opt.dx||0)*w,oy=h/2-(yl+yh)*scale/2+(opt.dy||0)*h
 const dep=new Float32Array(w*h).fill(-1e6),ids=new Int32Array(w*h).fill(-1)
 const image=new Uint8ClampedArray(w*h*4)
 for(const obj of data){
  const {p,faces,col,l,idx,step}=obj
  if(opt.quick&&[7,6,3].includes(l)&&!opt.layer&&opt.id==null&&!opt.only)continue
  for(let i=0;i<p.length;i+=3){p[i]=p[i]*scale+ox;p[i+1]=p[i+1]*scale+oy}
  for(let k=0;k<faces.length;k+=3){
   const i=faces[k],j=faces[k+1],t=faces[k+2]
   const x=p[i],y=p[i+1],z=p[i+2],u=p[j]-x,v=p[j+1]-y,q=p[j+2]-z,m=p[t]-x,n=p[t+1]-y,r=p[t+2]-z
   const det=u*n-v*m
   if(Math.abs(det)<.001)continue
   const xmin=Math.max(0,Math.ceil(Math.min(x,p[j],p[t]))),xmax=Math.min(w-1,Math.floor(Math.max(x,p[j],p[t])))
   const ymin=Math.max(0,Math.ceil(Math.min(y,p[j+1],p[t+1]))),ymax=Math.min(h-1,Math.floor(Math.max(y,p[j+1],p[t+1])))
   if(xmin>xmax||ymin>ymax)continue
   let ux=(v*r-q*n)*scale/det,uy=(q*m-u*r)*scale/det
   const inv=1/Math.sqrt(1+ux*ux+uy*uy)
   let light=.75+.42*Math.max(0,(-.49*ux-.72*uy+.48)*inv)+.1*(se-ce*uy)*inv
   let R=col[k],G=col[k+1],B=col[k+2]
   if(l===104){R=48;G=69;B=82;light+=.31*inv+.12*ux*inv}
   if(l===39){R=152;G=161;B=159} if(l===20){R=215;G=205;B=184}
   if(l===33){R=161;G=150;B=132}
   if(l===49&&B>150){R=86;G=117;B=128}
   if(l===43&&B>150){R=86;G=137;B=152}
   if(opt.stage!=null&&!opt.only&&step!==opt.stage){let c=.18*(R+G+B)/3+178;R=c;G=c;B=c-4}
   if(opt.stage===step&&!opt.only){R=205;G=78;B=40}
   if(opt.mono){R=232;G=229;B=218}
   R*=light;G*=light;B*=light
   const s=1/det
   for(let Y=ymin;Y<=ymax;Y++){
    let J=Y*w+xmin,b=((xmin-x)*n-(Y-y)*m)*s,c=(u*(Y-y)-v*(xmin-x))*s
    for(let X=xmin;X<=xmax;X++,J++,b+=n*s,c-=v*s){
     if(b<-.000001||c<-.000001||b+c>1.000001)continue
     const Z=z+b*q+c*r
     if(Z<dep[J])continue
     dep[J]=Z;ids[J]=idx;const T=4*J
     image[T]=R;image[T+1]=G;image[T+2]=B;image[T+3]=255
    }
   }
  }
 }
 const rad=Math.max(2,Math.min(55,scale*.9)),ray=[]
 for(let k=0;k<(opt.quick?0:24);k++){
  const d=1+(k+1)*rad/24
  ray.push([Math.round(Math.cos(k*2.4)*d)+w*Math.round(Math.sin(k*2.4)*d),d/scale])
 }
 for(let j=0;j<ids.length;j++){
  if(ids[j]<0)continue
  let ao=0,z=dep[j]
  const l=all[ids[j]].l
  let contour=1
  for(const d of [1,w]){
   if(ids[j+d]!==ids[j]&&Math.abs(z-dep[j+d])>.035)contour=Math.min(contour,.67)
   else if(l===104&&ids[j+d]!==ids[j])contour=.4
  }
  for(let k=0;k<ray.length;k++){
   const [offset,dist]=ray[k],delta=dep[j+offset]-z
   if(delta>dist*.75+.02&&delta<4)ao+=.014*(1-.38*k/24)
  }
  const mult=(1-ao)*contour
  for(let k=0;k<3;k++)image[j*4+k]*=mult
 }
 return {image,ids,scale,ox,oy}
}


let items,info,model
onmessage=async({data:m})=>{
 if(m.payload){
  items=m.layers.map(x=>[x]);info=m.info
  try{
  const r=await fetch("model.bin");if(!r.ok)throw Error("model");let bytes;
  if(typeof DecompressionStream==="function"&&r.body){bytes=new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer())}else{importScripts("inflate.js");bytes=self.inflateGzip(new Uint8Array(await r.arrayBuffer()))}
  model=unpack(bytes);postMessage({ready:true})}catch(e){postMessage({failed:true})}return
 }
 const {image,ids}=raster(model,m.w,m.h,m.opt)
 postMessage({id:m.id,image,ids,w:m.w,h:m.h,rev:m.rev},[image.buffer,ids.buffer])
}