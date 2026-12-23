import React, { useEffect, useState } from "react"
import * as THREE from "three"

// This textured surface shares the viewer root and trackball with the scans.
// Keep the photograph out of mesh analysis, trimming and manufacturing tools.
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

export default function ExoviewPhoto({ file, onPortrait }) {
  const [asset,setAsset] = useState(null)
  useEffect(()=>{
    let active=true, texture, geometry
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
      onPortrait(portraitCamera(attr.array,file.u))
      setAsset({texture,geometry,u:file.u})
    })().catch(()=>{if(active)window.parent.postMessage({type:"EXO_PHOTO_ERROR"},location.origin)})
    return ()=>{active=false;controller.abort();geometry?.dispose();texture?.image.close();texture?.dispose()}
  },[file.u,onPortrait])
  if(!asset||asset.u!==file.u)return null
  const alpha=file.gh?Math.min(file.o,.28):file.o
  asset.geometry.setDrawRange(file.cut?6:0,file.cut?Infinity:6)
  return <mesh geometry={asset.geometry} visible={file.v&&alpha>0} renderOrder={file.cut?100:10000} raycast={()=>null}>
    <meshBasicMaterial key={String(file.vc)} map={file.vc===false?null:asset.texture}
      color={file.vc===false?file.c:"white"} side={THREE.DoubleSide} toneMapped={false}
      opacity={alpha} transparent={!file.cut||alpha<1} depthTest={!!file.cut} depthWrite={!!file.cut&&alpha===1} wireframe={file.wf}/>
  </mesh>
}
