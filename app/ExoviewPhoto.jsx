import React, { useEffect, useState } from "react"
import * as THREE from "three"

// This textured surface shares the viewer root and trackball with the scans.
// Keep the photograph out of mesh analysis, trimming and manufacturing tools.
function smileGeometry(sheet) {
 if(sheet.length>1500000)return null
 const edges=new Map(), pts=new Map()
 const key=i=>sheet[i]+','+sheet[i+1]
 for(let i=30;i<sheet.length;i+=15)for(let k=0;k<3;k++){
   let a=i+5*k,b=i+5*((k+1)%3),u=key(a),v=key(b)
   pts.set(u,a)
   const id=u<v?u+'|'+v:v+'|'+u
   if(edges.has(id))edges.delete(id);else edges.set(id,[u,v])
 }
 const adj=new Map()
 for(const [a,b] of edges.values())for(const [u,v] of [[a,b],[b,a]]){if(!adj.has(u))adj.set(u,[]);adj.get(u).push(v)}
 const loops=[]
 for(const start of [...adj.keys()]){
   if(!adj.has(start))continue
   let ring=[],p=start,prev=null
   while(adj.has(p)){
    ring.push(pts.get(p))
    let next=adj.get(p).find(x=>x!==prev)
    adj.delete(p);prev=p;p=next
   }
   if(p===start&&ring.length>=3)loops.push(ring)
 }
 const xy=ring=>ring.map(i=>new THREE.Vector2(sheet[i],sheet[i+1]))
 const area=r=>Math.abs(THREE.ShapeUtils.area(xy(r)))
 loops.sort((a,b)=>area(b)-area(a))

 const ring=loops[1]
 if(!ring)return null
 const triangles=THREE.ShapeUtils.triangulateShape(xy(ring),[])
 if(triangles.length!==ring.length-2)return null
 return new Float32Array(triangles.flat().flatMap(k=>Array.from(sheet.subarray(ring[k],ring[k]+5))))
}

export function portraitCamera(sheet,u) {
  // The first two triangles span the full, uncut photograph.
  const box=new THREE.Box3()
  for(let i=0;i<30;i+=5)box.expandByPoint(new THREE.Vector3().fromArray(sheet,i))
  const [x,y,z]=box.getCenter(new THREE.Vector3()).toArray()
  const {x:w,y:h}=box.getSize(new THREE.Vector3())
  if(![x,y,z,w,h].every(Number.isFinite)||w<=0||h<=0)return null
  return {u,photoSize:[w,h],target:[x,y,z],up:[0,1,0],
    matrix:[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z+300,1]}
}

export default function ExoviewPhoto({ file, onPortrait, onFailure }) {
  const [asset,setAsset] = useState(null)
  useEffect(()=>{
    let active=true, texture, geometry, mouth
    if(!file.u?.startsWith("blob:"+location.origin+"/"))return
    const controller=new AbortController()
    ;(async()=>{
      const raw=await (await fetch(file.u,{signal:controller.signal})).arrayBuffer()
      const size=new DataView(raw).getUint32(0,true)
      if(size<180||size%60||size+4>=raw.byteLength)throw Error("Neplatná plocha fotografie")
      const bitmap=await createImageBitmap(new Blob([raw.slice(size+4)],{type:"image/jpeg"}))
      if(!active){bitmap.close();return}
      texture=new THREE.Texture(bitmap)
      texture.colorSpace=THREE.SRGBColorSpace
      texture.flipY=false
      texture.needsUpdate=true
      const attr=new THREE.InterleavedBuffer(new Float32Array(raw,4,size/4),5)
      geometry=new THREE.BufferGeometry()
      geometry.setAttribute("position",new THREE.InterleavedBufferAttribute(attr,3,0))
      geometry.setAttribute("uv",new THREE.InterleavedBufferAttribute(attr,2,3))
      geometry.setDrawRange(6,Infinity)
      const patch=smileGeometry(attr.array)
      const fill=new THREE.InterleavedBuffer(patch||attr.array.slice(0,30),5)
      mouth=new THREE.BufferGeometry()
      mouth.setAttribute("position",new THREE.InterleavedBufferAttribute(fill,3,0))
      mouth.setAttribute("uv",new THREE.InterleavedBufferAttribute(fill,2,3))
      const camera=portraitCamera(attr.array,file.u)
      if(camera)onPortrait(camera);else onFailure?.(file.u)
      setAsset({texture,geometry,mouth,u:file.u})
    })().catch(()=>{if(active)onFailure?.(file.u)})
    return ()=>{active=false;controller.abort();geometry?.dispose();mouth?.dispose();texture?.image.close();texture?.dispose()}
  },[file.u,onPortrait,onFailure])
  if(!asset||asset.u!==file.u)return null
  const alpha=file.o??1
  const smile=file.smileOpacity??1
  const shown=file.smileVisible??(file.cut===false&&file.v!==false)
  return <>
    <mesh geometry={asset.geometry} visible={file.v!==false&&alpha>0} renderOrder={100} raycast={()=>null}>
      <meshBasicMaterial map={asset.texture} side={THREE.DoubleSide} toneMapped={false}
        opacity={alpha} transparent={alpha<1} depthWrite={alpha===1}/>
    </mesh>
    <mesh geometry={asset.mouth} visible={shown&&smile>0} renderOrder={10000} raycast={()=>null}>
      <meshBasicMaterial map={asset.texture} side={THREE.DoubleSide} toneMapped={false}
        opacity={smile} transparent depthTest={false} depthWrite={false}/>
    </mesh>
  </>
}
