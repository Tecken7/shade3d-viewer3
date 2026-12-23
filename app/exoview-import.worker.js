// Read only the embedded data. Never load the input as a document.
function check(ok,msg='Neplatná nebo nepodporovaná data Exoview.'){if(!ok)throw Error(msg)}
function unbase(s){return Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),x=>x.charCodeAt(0))}
function base(b){let s='';for(let i=0;i<b.length;i+=16384)s+=String.fromCharCode(...b.subarray(i,i+16384));return btoa(s)}
// Bounded LZMA1 decoder for the OpenCTM MG2 stream (lc=3, lp=0, pb=2).
function expand(src,size){
 check(src[0]===93&&src[5]===0&&size<=64000000)
 const out=new Uint8Array(size),probs=new Uint16Array(8192).fill(1024)
 let ip=6,range=4294967295,code=0,p=0,state=0,rep=[0,0,0,0]
 function byte(){check(ip<src.length);return src[ip++]}
 for(let i=0;i<4;i++)code=code*256+byte()
 function bit(k){
  if(range<16777216){range*=256;code=code*256+byte()}
  const prob=probs[k],bound=k<0?Math.floor(range/2):(range>>>11)*prob
  if(k<0)range=bound*2
  if(code<bound){if(k>=0)probs[k]+=((2048-prob)>>5);range=bound;return 0}
  if(k>=0)probs[k]-=prob>>5
  code-=bound;range-=bound;return 1
 }
 function tree(start,n,rev=false){
  let j=1,t=0
  for(let i=0;i<n;i++){let b=bit(start+j);j=2*j+b;t+=b*(1<<i)}
  return rev?t:j-(1<<n)
 }
 function length(start,pos){
  if(!bit(start))return 2+tree(start+2+8*pos,3)
  if(!bit(start+1))return 10+tree(start+34+8*pos,3)
  return 18+tree(start+66,8)
 }
 while(p<size){
  let pos=p%4,idx=state*4+pos,len
  if(!bit(idx)){
   let k=2048+((out[p-1]||0)>>5)*768,v=1,match=out[p-rep[0]-1],same=state>=7
   while(v<256){
    let m=(match>>7)&1;match<<=1
    let b=bit(k+v+(same?256*(1+m):0))
    if(m!==b)same=false
    v=2*v+b
   }
   out[p++]=v&255;state=state<4?0:state<10?state-3:state-6
   continue
  }
  if(bit(48+state)){
   if(!bit(60+state)){
    if(!bit(96+idx)){len=1;state=state<7?9:11}
   }else{
    let pick=!bit(72+state)?1:2+bit(84+state)
    rep.unshift(rep.splice(pick,1)[0])
   }
   if(!len){len=length(512,pos);state=state<7?8:11}
  }else{
   len=length(160,pos);state=state<7?7:10
   let slot=tree(900+64*Math.min(3,len-2),6),dist=slot
   if(slot>=4){
    let n=(slot>>1)-1
    dist=(2+(slot&1))*2**n
    if(slot<14)dist+=tree(1200+dist-slot-1,n,true)
    else{
     for(let j=n-1;j>=4;j--)dist+=bit(-1)*2**j
     dist+=tree(1400,4,true)
    }
   }
   rep.unshift(dist);rep.pop()
  }
  check(rep[0]<p&&p+len<=size)
  while(len--){out[p]=out[p-rep[0]-1];p++}
 }
 return out
}
function parseExo(html){
 const match=/DentalWebGL\.m_Data\s*=\s*\{\s*"data"\s*:\s*"([A-Za-z0-9+/=]+)"/.exec(html)
 check(match,'V souboru chybí podporovaná data DentalWebGL.')
 const a=unbase(match[1]),d=new DataView(a.buffer),u=i=>d.getUint32(i,true),f=i=>d.getFloat32(i,true)
 const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
 const text=(i,n)=>new TextDecoder().decode(a.subarray(i,i+n))
 function find(str,from){
  for(let i=from;(i=a.indexOf(str.charCodeAt(0),i))>=0;i++)if(text(i,str.length)===str)return i
  return -1
 }
 let cam=find('Smile Design View',0)
 if(cam<0)cam=find('Default view',0)
 check(cam>=4,'Chybí kamera scény.')
 cam+=Math.ceil(u(cam-4)/4)*4
 const rows=seq(3,i=>seq(4,j=>f(cam+i*16+j*4))),eye=rows.map(r=>r[3])
 const R=rows.map(r=>r.slice(0,3))
 check(R.every(r=>Math.abs(Math.hypot(...r)-1)<.001)&&eye.every(Number.isFinite))
 let models=[],photos=[],total=0
 for(let i=find('OCTM',0);i>=0;i=find('OCTM',i+4)){
  if(u(i+4)!==5)continue
  check(text(i+8,3)==='MG2','Tato verze komprese není podporovaná.')
  let n=u(i+12),nf=u(i+16),nt=u(i+20),na=u(i+24),end=i+u(i-4)
  total+=n+nf
  check(n&&nf&&total<5000000&&nt<=1&&na<=2&&end>i+84&&end<=a.length&&models.length<64&&photos.length<8)
  const g=i+36+u(i+32);check(text(g,4)==='MG2H')
  const div=seq(3,j=>u(g+36+4*j)),mn=seq(3,j=>f(g+12+4*j)),step=mn.map((x,j)=>(f(g+24+4*j)-x)/div[j])
  let at=g+48
  function block(tag,n,w,meta=0){
   check(text(at,4)===tag)
   at+=4
   for(let j=0;j<meta;j++)at+=4+u(at)
   let unit=meta?f(at):1;if(meta)at+=4
   let len=u(at);at+=4
   check(at+5+len<=end)
   const buf=expand(a.subarray(at,at+5+len),4*n*w),b=new Float32Array(n*w)
   at+=5+len
   for(let k=0;k<w;k++){
    let sum=0
    for(let j=0;j<n;j++){
     let x=j+n*k,delta=0
     for(let h=0;h<4;h++)delta=delta*256+buf[x+n*w*h]
     if(meta){sum+=(delta>>>1)^-(delta&1);b[j*w+k]=sum*unit}
     else b[j*w+k]=delta
    }
   }
   return b
  }
  const p=block('VERT',n,3),grid=block('GIDX',n,1),faces=block('INDX',nf,3)
  let cell=0
  for(let j=0;j<n;j++){
   cell+=grid[j]
   let t=cell
   for(let k=0;k<3;k++){
    let x=j*3+k,blockDelta=p[x]*f(g+4)
    p[x]=mn[k]+t%div[k]*step[k]+p[x]*f(g+4)
    if(j&&k===0&&!grid[j])p[x]=p[x-3]+blockDelta

    t=Math.floor(t/div[k])
    check(Math.abs(p[x])<1e5)
   }
  }
  for(let j=0;j<faces.length;j+=3){
   if(j)faces[j]+=faces[j-3]
   faces[j+1]+=j&&faces[j]===faces[j-3]?faces[j-2]:faces[j]
   faces[j+2]+=faces[j]
   check(Math.max(faces[j],faces[j+1],faces[j+2])<n)
  }
  if(u(i+28)&1){check(text(at,4)==='NORM');at+=13+u(at+4)}
  const uv=nt?block('TEXC',n,2,2):null
  let rgb=null
  for(let j=0;j<na;j++){
   let name=text(at+8,u(at+4)),attr=block('ATTR',n,4,1)
   if(name==='Color'){rgb=new Uint8ClampedArray(n*3);for(let l=0;l<n*3;l++)rgb[l]=255*attr[l+Math.floor(l/3)]}
  }
  const mesh={p,idx:new Uint32Array(faces),rgb}
  if(uv){
   let start=a.indexOf(255,end)
   while(start>=0&&start<end+512&&a[start+1]!==216)start=a.indexOf(255,start+1)
   check(start>=end&&start<end+512&&a[start+1]===216)
   let stop=start+2;while(stop<a.length-1&&(a[stop]!==255||a[stop+1]!==217))stop++
   check(stop<a.length-1)
   photos.push({...mesh,uv,start,stop:stop+2})
  }else{
   const group=text(end,Math.min(150,a.length-end)),label=group.match(/(\d{2}): [A-Za-z]/)
   mesh.tooth=label?Number(label[1]):0
   mesh.jaw=/jaw scans|antagonist|kiefer/i.test(group)||(!mesh.tooth&&!!rgb)
   mesh.role=/lower|mandib|unterkiefer/i.test(group)?1:/upper|maxill|oberkiefer/i.test(group)?0:null
   models.push(mesh)
  }
  i=end-4
 }
 check(models.length,'Nebyly nalezeny 3D objekty.')
 photos.sort((x,y)=>y.p.length-x.p.length)
 return {models,R,eye,photo:photos[0],opening:photos[1],jpg:photos.length?base(a.subarray(photos[0].start,photos[0].stop)):null}
}
// Read binary triangle scans. File names never participate in registration.
function scan(buffer){
 const a=new Uint8Array(buffer),d=new DataView(buffer),u=i=>d.getUint32(i,true)
 const h=new TextDecoder().decode(a.subarray(0,8192))
 if(!h.startsWith('ply')){
  const n=u(80);check(n>0&&n<=800000&&84+50*n===a.length,'Vyberte binární PLY nebo STL.')
  const p=new Float32Array(9*n)
  for(let i=0;i<p.length;i++){
   p[i]=d.getFloat32(96+50*Math.floor(i/9)+4*(i%9),true)
   check(Math.abs(p[i])<100000)
  }
  return {p,idx:Uint32Array.from({length:p.length/3},(_,i)=>i)}
 }
 let start=a.indexOf(101)
 while(start>=0&&start<8192&&String.fromCharCode(...a.subarray(start,start+10))!=='end_header')start=a.indexOf(101,start+1)
 check(start>=0&&start<8192&&h.includes('format binary_little_endian'),'Vyžaduje se binární PLY little-endian.')
 start+=10;if(a[start]===13)start++;check(a[start++]===10)
 const vertex=h.split('element vertex ')[1].split('element face ')[0],n=parseInt(vertex),nf=+h.match(/element face (\d+)/)[1]
 check(n>0&&nf>0&&n<=2000000&&nf<=4000000&&h.match(/property list (uchar|uint8) (u?int(32)?) vertex_ind/))
 let offsets={},stride=0
 for(let [,type,key] of vertex.matchAll(/property (\w+) (\w+)/g)){
  let size={float:4,float32:4,uchar:1,uint8:1,double:8,int:4,ushort:2}[type];check(size)
  offsets[key]=[stride,type];stride+=size
 }
 const p=new Float32Array(3*n),rgb=offsets.red?new Uint8Array(3*n):null
 for(let k=0;k<3;k++){
  const [offset,type]=offsets['xyz'[k]];check(['float','float32','double'].includes(type))
  for(let j=0;j<n;j++){
   let x=start+j*stride
   p[j*3+k]=type==='double'?d.getFloat64(x+offset,true):d.getFloat32(x+offset,true);check(Math.abs(p[j*3+k])<100000)
   if(rgb)rgb[j*3+k]=a[x+offsets[['red','green','blue'][k]][0]]
  }
 }
 const idx=new Uint32Array(3*nf)
 for(let j=0,x=start+n*stride;j<nf;j++,x+=13){
  check(a[x]===3,'PLY musí mít trojúhelníkové stěny.')
  for(let k=0;k<3;k++){let id=u(x+1+4*k);check(id<n);idx[3*j+k]=id}
 }
 return {p,idx,rgb}
}
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),mv=(A,x)=>A.map(r=>dot(r,x))
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i])
const tr=A=>A[0].map((_,i)=>A.map(r=>r[i])),mul=(A,B)=>A.map(r=>mv(tr(B),r))
const det=A=>dot(A[0],A[1].map((_,i)=>A[1][(i+1)%3]*A[2][(i+2)%3]-A[2][(i+1)%3]*A[1][(i+2)%3]))
const mean=P=>P.reduce(add,[0,0,0]).map(x=>x/P.length)
const apply=(T,p)=>add(mv(T.A,p),T.b)
const sample=(p,n)=>seq(Math.min(p.length/3,n),i=>{let k=3*Math.floor(i*(p.length/3)/Math.min(p.length/3,n));return [p[k],p[k+1],p[k+2]]})
function eig(M){
 let n=M.length,V=seq(n,i=>seq(n,j=>+(i===j)))
 for(let it=0;it<55;it++){
  let a=0,b=1
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(M[i][j])>Math.abs(M[a][b])){a=i;b=j}
  if(Math.abs(M[a][b])<1e-10)break
  let t=Math.atan2(2*M[a][b],M[b][b]-M[a][a])/2
  for(let X of [M,V])for(let row of X){
   let u=row[a],v=row[b];row[a]=u*Math.cos(t)-v*Math.sin(t);row[b]=u*Math.sin(t)+v*Math.cos(t)
  }
  M=tr(M)
  for(let row of M){
   let u=row[a],v=row[b];row[a]=u*Math.cos(t)-v*Math.sin(t);row[b]=u*Math.sin(t)+v*Math.cos(t)
  }
  M=tr(M)
 }
 return seq(n,i=>i).sort((i,j)=>M[j][j]-M[i][i]).map(i=>V.map(r=>r[i]))
}
function moments(X,Y){
 let x=mean(X),y=mean(Y),S=seq(3,()=>[0,0,0])
 for(let i=0;i<X.length;i++)for(let j=0;j<3;j++)for(let k=0;k<3;k++)S[j][k]+=(X[i][j]-x[j])*(Y[i][k]-y[k])
 return {x,y,S}
}
// Absolute orientation using Horn's unit quaternion. No scale or reflection.
function rigid(X,Y){
 let {x,y,S:[[a,b,c],[d,e,f],[g,h,i]]}=moments(X,Y)
 let [w,l,m,n]=eig([[a+e+i,f-h,g-c,b-d],[f-h,a-e-i,b+d,g+c],[g-c,b+d,e-a-i,f+h],[b-d,g+c,f+h,i-a-e]])[0]
 let A=[[1-2*(m*m+n*n),2*(l*m-n*w),2*(l*n+m*w)],[2*(l*m+n*w),1-2*(l*l+n*n),2*(m*n-l*w)],[2*(l*n-m*w),2*(m*n+l*w),1-2*(l*l+m*m)]]
 return {A,b:sub(y,mv(A,x))}
}
function tree(P,k=0){
 if(!P.length)return null
 P.sort((a,b)=>a[k]-b[k]);let i=P.length>>1
 return {p:P[i],k,left:tree(P.slice(0,i),(k+1)%3),right:tree(P.slice(i+1),(k+1)%3)}
}
function near(root,q){
 let best=Infinity,point
 function visit(o){
  if(!o)return
  let {p,k,left,right}=o,d=q[k]-p[k],s=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2
  if(s<best){best=s;point=p}
  visit(d<0?left:right)
  if(d*d<best)visit(d<0?right:left)
 }
 visit(root);return [Math.sqrt(best),point]
}
function fit(source,target){
 const X=sample(source.p,7000),Y=sample(target.p,7000)
 const a=moments(X,X),b=moments(Y,Y),U=eig(a.S),V=eig(b.S)
 let root=tree(sample(target.p,65000)),best=null
 function pairs(T,P){return P.map(p=>[...near(root,apply(T,p)),p]).sort((a,b)=>a[0]-b[0])}
 const small=sample(source.p,500)
 for(let mask=0;mask<8;mask++){
  let A=mul(tr(V),U.map((r,j)=>r.map(x=>mask&(1<<j)?-x:x)))
  if(det(A)<0)continue
  let T={A,b:sub(b.x,mv(A,a.x))},q=pairs(T,small),score=q[Math.floor(q.length*.75)][0]
  if(!best||score<best.score)best={score,T}
 }
 let T=best.T
 const S=sample(source.p,2300)
 for(let i=0;i<38;i++){
  let all=pairs(T,S),ok=all.slice(0,Math.floor(all.length*.88))
  let next=rigid(ok.map(r=>r[2]),ok.map(r=>r[1]))
  let delta=Math.hypot(...sub(next.b,T.b))+Math.hypot(...sub(next.A.flat(),T.A.flat()))*25
  T=next;if(delta<.0005)break
 }
 let q=pairs(T,X),inv=tr(T.A),back=tree(sample(source.p,72000)),rev=Y.map(y=>near(back,mv(inv,sub(y,T.b)))[0]).sort((a,b)=>a-b)
 const median=q[Math.floor(q.length*.5)][0],p90=Math.max(q[Math.floor(q.length*.9)][0],rev[Math.floor(rev.length*.9)])
 return {T,median,p90,ok:median<.36&&p90<.75&&Math.abs(det(T.A)-1)<1e-5}
}
function orient(p,A,b=[0,0,0]){
 let q=new Float32Array(p.length)
 for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++)q[i+k]=b[k]+A[k][0]*p[i]+A[k][1]*p[i+1]+A[k][2]*p[i+2]
 return q
}
function makeScene(data,entries){
 let {photo,R,eye,jpg}=data
 const scene={models:[],labels:entries.map(x=>x.label),eye:mv(R,eye),jpg,surface:'',smile:[0,0,0],face:[0,0,0],span:[300,430],width:80}
 if(!photo)return scene
 const {idx,uv}=photo,p=orient(photo.p,R),sheet=new Float32Array(5*(6+idx.length))
 let corners=[[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>{
  let best=Infinity,at=-1
  for(let i=0;i<uv.length/2;i++){let d=Math.hypot(uv[2*i]-x,uv[2*i+1]-y);if(d<best){best=d;at=i}}
  check(best<.01,'Export má neobvyklý výřez fotografie.')
  return [...p.slice(at*3,at*3+3),x,y]
 })
 for(let [i,k] of [0,1,2,2,1,3].entries())sheet.set(corners[k],i*5)
 for(let i=0;i<idx.length;i++){
  let j=idx[i];sheet.set(p.subarray(j*3,j*3+3),30+i*5);sheet.set(uv.subarray(j*2,j*2+2),33+i*5)
 }
 scene.surface=sheet
 scene.face=mean(corners.map(c=>c.slice(0,3)))
 scene.span=[1,2].map(i=>Math.hypot(...sub(corners[i].slice(0,3),corners[0].slice(0,3)))*1.05)
 let jaw=entries.find(x=>x.mesh.jaw)||entries[0]
 let center=mv(R,mean(sample(jaw.mesh.p,4000)))
 scene.smile=[center[0],center[1],scene.face[2]]
 if(data.opening){
  let mouth=orient(data.opening.p,R)
  for(let k=0;k<3;k++){let min=Infinity,max=-Infinity;for(let i=k;i<mouth.length;i+=3){min=Math.min(min,mouth[i]);max=Math.max(max,mouth[i])}scene.smile[k]=(min+max)/2;if(!k)scene.width=Math.max(45,(max-min)*1.38)}
 }
 return scene
}
function combine(data,files,fits,choices,labels,extra,confirmed){
 const used=new Set(),entries=[]
 const jaws=data.models.flatMap((m,i)=>m.jaw?[i]:[])
 let shared=null
 for(let i=0;i<data.models.length;i++){
  const original=data.models[i],j=choices[i]
  let mesh=original
  if(j>=0){
   check(!used.has(j),'Každý soubor lze použít jen jednou.');used.add(j)
   const result=fits[i][j]
   check(result?.ok,'Geometrie neodpovídá. Vyberte jiný soubor.')
   let {A,b}=result.T
   if(original.jaw){
    if(shared){
     check(confirmed,'Potvrďte společnou souřadnou soustavu obou skenů.')
     const dif=sample(files[j].p,300).map(p=>Math.hypot(...sub(apply(shared,p),apply(result.T,p))))
     check(Math.max(...dif)<.35,'Samostatné transformace se liší. Pro zachování skusu použijte původní scénu.')
     A=shared.A;b=shared.b
    }else shared=result.T
   }
   mesh={...files[j],jaw:original.jaw,p:orient(files[j].p,A,b)}
  }
  entries.push({mesh,label:labels[i]})
 }
 if(extra>=0){
  check(jaws.length===1&&shared&&confirmed&&!used.has(extra),'Pro doplnění čelisti potvrďte společný skus a vyberte dva různé skeny.')
  check(!fits[jaws[0]][extra]?.ok,'Druhý soubor odpovídá stejné čelisti.')
  const opposite=labels[jaws[0]]==='Horní čelist'?'Dolní čelist':'Horní čelist'
  check(['Horní čelist','Dolní čelist'].includes(labels[jaws[0]]),'Označte čelist v Exoview.')
  entries.push({mesh:{...files[extra],jaw:true,p:orient(files[extra].p,shared.A,shared.b)},label:opposite})
 }
 return native(data,entries)
}
function mini(m,R){
 let P=sample(m.p,5000),B=R||eig(moments(P,P).S)
 let q=orient(m.p,B),c=mean(sample(q,5000)),radius=0
 for(let i=0;i<q.length;i+=3)radius=Math.max(radius,Math.hypot(q[i]-c[0],q[i+1]-c[1],q[i+2]-c[2]))
 for(let i=0;i<q.length;i++)q[i]=(q[i]-c[i%3])/(radius||1)
 return {p:q,idx:m.idx,rgb:m.rgb}
}

function ply(m,R){
 const p=orient(m.p,R),n=p.length/3,colors=m.rgb
 const head=['ply','format binary_little_endian 1.0','element vertex '+n,'property float x','property float y','property float z']
 if(colors)head.push('property uchar red','property uchar green','property uchar blue')
 head.push('element face '+m.idx.length/3,'property list uchar int vertex_indices','end_header','')
 const out=new DataView(new ArrayBuffer(n*(colors?15:12)+m.idx.length/3*13))
 let k=0
 for(let i=0;i<n;i++){
  for(let j=0;j<3;j++){out.setFloat32(k,p[3*i+j],true);k+=4}
  if(colors)for(let j=0;j<3;j++)out.setUint8(k++,colors[3*i+j])
 }
 for(let i=0;i<m.idx.length;i+=3){
  out.setUint8(k++,3)
  for(let j=0;j<3;j++){out.setUint32(k,m.idx[i+j],true);k+=4}
 }
 return new Blob([head.join('\n'),out.buffer],{type:'application/octet-stream'})
}
function native(data,entries){
 const d=makeScene(data,entries),R=data.R.map((r,i)=>i===2?r.map(x=>-x):r)
 const parts=entries.map(({mesh,label})=>({name:label+'.ply',blob:ply(mesh,R),mini:mini(mesh,R),vc:!!mesh.rgb}))
 let focus=mv(R,mean(sample((entries.find(e=>e.mesh.jaw)||entries[0]).mesh.p,2000)))
 if(d.surface){
  const sheet=d.surface,eye=d.eye
  // Project the Exoview photo at the incisor depth for the orthographic camera.
  const teeth=entries.filter(e=>/Zub (11|12|21|22)$/.test(e.label))
  const depth=teeth.length?mean(teeth.map(e=>mv(data.R,mean(sample(e.mesh.p,400)))))[2]:d.smile[2]+9
  function project(v,k,z){return eye[k]+(v-eye[k])*(depth-eye[2])/(z-eye[2])}
  for(let i=0;i<sheet.length;i+=5){
   sheet[i]=project(sheet[i],0,sheet[i+2]);sheet[i+1]=project(sheet[i+1],1,sheet[i+2]);sheet[i+2]*=-1
  }
  focus=[project(d.smile[0],0,d.smile[2]),project(d.smile[1],1,d.smile[2]),-depth]
  const jpg=unbase(d.jpg)
  parts.push({name:'Fotografie.jpg',photo:true,vc:true,blob:new Blob([new Uint32Array([sheet.byteLength]),sheet,jpg]),image:new Blob([jpg],{type:'image/jpeg'})})
 }
 const [x,y,z]=focus
 return {parts,camera:{target:focus,up:[0,1,0],matrix:[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z+300,1],zoom:1000/(d.width*1.04),canvasSize:[1000,1000]}}
}
let data,files,fits
self.onmessage=async({data:req})=>{
 try{
  if(req.html){
   check(req.html.size<=120e6&&req.scans.length<=8&&req.scans.reduce((n,f)=>n+f.size,0)<=180e6,'Vyberte nejvýše osm skenů do 180 MB celkem.')
   data=parseExo(await req.html.text())
   files=[]
   for(const f of req.scans)files.push(scan(await f.arrayBuffer()))
   fits=data.models.map(m=>files.map((s,j)=>{
    if(!m.jaw)return null
    postMessage({progress:'Porovnávám sken '+(j+1)+' z '+files.length+'…'})
    return fit(s,m)
   }))
   const best=fits.flat().filter(x=>x?.ok).sort((a,b)=>a.median-b.median)[0]
   const minis=files.map((m,i)=>{
    const reg=fits.map(row=>row[i]).find(f=>f?.ok)||best
    return reg?mini(m,mul(data.R,reg.T.A)):mini(m)
   })
   postMessage({models:data.models.map(m=>({jaw:m.jaw,tooth:m.tooth,role:m.role,mini:m.jaw?mini(m,data.R):null})),minis,fits,photo:!!data.jpg})
  }else{
   const {choices,labels,extra,confirmed}=req
   for(const side of ['Horní čelist','Dolní čelist'])check(labels.filter(x=>x===side).length<2,'Zkontrolujte označení čelistí.')
   postMessage({scene:combine(data,files,fits,choices,labels,extra,confirmed)})
  }
 }catch(e){postMessage({error:e.message})}
}
