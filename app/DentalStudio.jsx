"use client"
import React,{useEffect,useRef,useState} from "react"
import * as THREE from "three"
import {useThree} from "@react-three/fiber"

// Artistic approximations for preview only. All colors stored as sRGB swatches.
const presets={
 enamel:["Sklovina","#c8ab84","#e7dac0","#ced1cd",.30,0,.42,.42,.36],
 dentin:["Dentin","#b28b60","#cfaf83","#dac399",.47,0,.29,.12,.17],
 gingiva:["Gingiva","#bc6665","#cc7776","#da8a85",.41,0,.64,.18,.38],
 zirconia:["Zirkon","#cfb899","#e1d4be","#e5dfd3",.32,0,.17,.12,.26],
 ceramic:["Lithium disilikát","#cfb392","#e5d6bd","#d4d7d2",.24,0,.31,.36,.48],
 titanium:["Titan","#93979b","#93979b","#93979b",.35,1,0,0,.14]
}
const channels=["r","m","sss","edge","gloss"]
function preset(id){
 const p=presets[id]
 return {id,colors:p.slice(1,4),axis:[0,-1,0],...Object.fromEntries(channels.map((k,i)=>[k,p[i+4]]))}
}
export function readDental(data){
 const rows=data?.dental?.version===1?data.dental.rows:null
 if(!Array.isArray(rows))return {}
 const pairs=[]
 for(const row of rows.slice(0,250)){
  if(typeof row?.key!=="string"||!Object.hasOwn(presets,row.id))continue
  const p=preset(row.id)
  if(Array.isArray(row.colors)&&row.colors.length===3&&row.colors.every(c=>/^#[a-f0-9]{6}$/i.test(c)))p.colors=row.colors
  if(Array.isArray(row.axis)&&row.axis.length===3&&row.axis.every(Number.isFinite)&&Math.abs(Math.hypot(...row.axis)-1)<.01)p.axis=row.axis
  for(const k of channels)if(Number.isFinite(row[k]))p[k]=THREE.MathUtils.clamp(row[k],0,1)
  pairs.push([row.key,p])
 }
 return Object.fromEntries(pairs)
}
export function dentalKey(files,i){
 const name=f=>f.rawName||f.name
 const n=name(files[i])
 return JSON.stringify([n,files.slice(0,i).filter(f=>name(f)===n).length])
}
export function saveDental(files,settings){
 const rows=files.flatMap((f,i)=>{const key=dentalKey(files,i);return settings[key]?[{key,...settings[key]}]:[]})
 return rows.length?{version:1,rows}:undefined
}

const uniformsCache=new WeakMap()
const boundsCache=new WeakMap()
function projectedRange(geometry,axis){
 let e=boundsCache.get(geometry)
 if(e&&e.axis.equals(axis))return e.range
 const p=geometry.attributes.position
 let min=Infinity,max=-Infinity
 for(let i=0;i<p.count;i++){
  const h=axis.x*p.getX(i)+axis.y*p.getY(i)+axis.z*p.getZ(i)
  min=Math.min(min,h);max=Math.max(max,h)
 }
 const range=new THREE.Vector2(min,1/Math.max(.00001,max-min))
 boundsCache.set(geometry,{axis,range})
 return range
}

// Modify only the visual material. No texture, geometry or scan colors are overwritten.
export function dentalMaterial(mat,mesh,profile){
 if(!mat?.isMeshStandardMaterial||!profile)return
 const prev=mat.onBeforeCompile,cache=mat.customProgramCacheKey,base=cache.call(mat)
 const rough=mat.roughness,metal=mat.metalness
 const axis=new THREE.Vector3().fromArray(profile.axis)
 const span=projectedRange(mesh.geometry,axis)
 const [a,b,c]=profile.colors.map(hex=>new THREE.Color(hex))
 mat.roughness=profile.r;mat.metalness=profile.m
 mat.customProgramCacheKey=()=>base+"|cc-dental-v1"
 const uniforms=uniformsCache.get(mat)||{}
 uniformsCache.set(mat,uniforms)
  for(const [k,value] of Object.entries({ccAxis:axis,ccSpan:span,ccNeck:a,ccBody:b,ccTip:c,ccSoft:profile.sss,ccEdge:profile.edge,ccGloss:profile.gloss,ccWarm:profile.id==="gingiva"?new THREE.Vector3(1,.32,.22):new THREE.Vector3(1,.86,.68)})){ uniforms[k]??={}; uniforms[k].value=value }
 mat.onBeforeCompile=function(shader,...args){
  prev.call(this,shader,...args)
  Object.assign(shader.uniforms,uniforms)
  shader.vertexShader="uniform vec3 ccAxis; uniform vec2 ccSpan; varying float ccHeight;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n ccHeight=clamp((dot(position,ccAxis)-ccSpan.x)*ccSpan.y,0.,1.);")
  // Single-pass wrapped diffuse and tinted backlight, not a physical thickness solve.
  const lighting=THREE.ShaderChunk.lights_physical_pars_fragment.replace("reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );",`
   float ccN = dot(geometryNormal,directLight.direction);
   float ccWrap = max(0.,(ccN+.42)/1.42);
   float ccBack = max(-ccN,0.) * pow(max(dot(geometryViewDir,-directLight.direction),0.),3.);
   vec3 ccDiffuse = mix(vec3(dotNL),ccWrap*ccWarm,ccSoft*.74);
   ccDiffuse += ccWarm*ccBack*(ccSoft*.21+ccEdge*.55*smoothstep(.57,1.,ccHeight));
   reflectedLight.directDiffuse += directLight.color*ccDiffuse*BRDF_Lambert(material.diffuseColor);
   float ccHighlight=pow(max(0.,dot(reflect(-directLight.direction,geometryNormal),geometryViewDir)),64.);
   reflectedLight.directSpecular += directLight.color*(ccGloss*.085*ccHighlight*dotNL);
  `)
  shader.fragmentShader="varying float ccHeight; uniform vec3 ccNeck,ccBody,ccTip,ccWarm; uniform float ccSoft,ccEdge,ccGloss;\n"+shader.fragmentShader
   .replace("#include <lights_physical_pars_fragment>",lighting)
   .replace("#include <color_fragment>",`#include <color_fragment>
    diffuseColor.rgb=mix(mix(ccNeck,ccBody,smoothstep(.02,.48,ccHeight)),ccTip,smoothstep(.52,.98,ccHeight));`)
   .replace("#include <opaque_fragment>",`
    float ccRim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
    outgoingLight+=ccEdge*smoothstep(.65,1.,ccHeight)*(.025+.14*ccRim)*ccTip;
    #include <opaque_fragment>`)
 }
 mat.needsUpdate=true
 return ()=>{mat.roughness=rough;mat.metalness=metal;mat.onBeforeCompile=prev;mat.customProgramCacheKey=cache;mat.needsUpdate=true}
}

// Robust neighborhood on the original colored surface. Samples are in linear RGB.
export function scanSample(hit){
 const mesh=hit.object,geom=mesh.geometry,pos=geom.attributes.position,colors=mesh.userData._originalColors||geom.attributes.color
 if(!colors||!hit.face)throw Error("Vyberte barevný povrch PLY.")
 const p=mesh.worldToLocal(hit.point.clone()),scale=mesh.getWorldScale(new THREE.Vector3())
 const radius=.65/Math.max(Math.abs(scale.x),.0001)
 const normal=geom.attributes.normal,face=hit.face,ns=new THREE.Vector3()
 const rows=[],v=new THREE.Vector3()
 for(let i=0;i<pos.count;i++){
  if(Math.abs(pos.getX(i)-p.x)>radius)continue
  v.fromBufferAttribute(pos,i)
  if(v.distanceToSquared(p)>radius*radius)continue
  if(normal&&ns.fromBufferAttribute(normal,i).dot(face.normal)<.45)continue
  if(Math.abs(v.sub(p).dot(face.normal))>radius*.45)continue
  rows.push([colors.getX(i),colors.getY(i),colors.getZ(i)])
 }
 if(!rows.length)for(const i of [face.a,face.b,face.c])rows.push([colors.getX(i),colors.getY(i),colors.getZ(i)])
 const rgb=[0,1,2].map(k=>{
  const values=rows.map(r=>r[k]).filter(Number.isFinite).sort((a,b)=>a-b)
  if(!values.length)throw Error("Vzorek není čitelný.")
  return values[Math.floor(values.length/2)]
 })
 return {hex:"#"+new THREE.Color(...rgb).getHexString(),point:hit.point.clone(),count:rows.length}
}
export function DentalBridge({bridge}){
 const {gl,camera}=useThree()
 useEffect(()=>{bridge.current={canvas:gl.domElement,camera};return ()=>{bridge.current=null}},[gl,camera,bridge])
 return null
}
function pickScan(event,bridge,objects,files,visible,source){
 const {canvas,camera}=bridge.current,rect=canvas.getBoundingClientRect()
 const mouse=new THREE.Vector2(2*(event.clientX-rect.left)/rect.width-1,1-2*(event.clientY-rect.top)/rect.height)
 const ray=new THREE.Raycaster(),meshes=[]
 ray.setFromCamera(mouse,camera);ray.firstHitOnly=true
 files.forEach((f,i)=>{
  if(visible[i]===false||(source&&source!==f.url))return
  const root=objects.current[f.url]
  root?.traverseVisible(mesh=>{if(mesh.isMesh&&mesh.userData._originalColors)meshes.push(mesh)})
 })
 const hit=ray.intersectObjects(meshes,false)[0]
 if(!hit)throw Error("Klikněte na viditelný barevný sken. Zkontrolujte výběr zdroje.")
 const sample=scanSample(hit)
 return {...sample,mesh:hit.object}
}
function axisFor(obj,direction){
 const mesh=obj?.isMesh?obj:obj?.getObjectByProperty("isMesh",true)
 if(!mesh)return [0,-1,0]
 mesh.updateWorldMatrix(true,false)
 return direction.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).transpose()).normalize().toArray()
}

export default function DentalStudio({files,folders,objects,visible,bridge,settings,change,compare,setCompare,close,mobile}){
 const options=[...folders.map(g=>({label:g.name+" · "+g.urls.length,indices:files.flatMap((f,i)=>g.urls.includes(f.url)?[i]:[]),key:"g"+g.index})),...files.map((f,i)=>({label:f.name,indices:[i],key:dentalKey(files,i)}))]
 const [target,select]=useState(""),[source,setSource]=useState(""),[mode,start]=useState(0),[samples,collect]=useState([]),[message,notify]=useState("")
 const chosen=options.find(o=>o.key===target)||options[0]
 const ids=chosen.indices
 const profiles=ids.map(i=>settings[dentalKey(files,i)])
 const current=profiles.find(Boolean)
 const labels=["Krček","Tělo","Incize"]
 const cancel=()=>{start(0);collect([]);notify("")}
 useEffect(()=>{
  const esc=e=>{if(e.key==="Escape"){if(mode)cancel();else close()}}
  window.addEventListener("keydown",esc)
  return ()=>window.removeEventListener("keydown",esc)
 })
 function apply(fn){
  const next={...settings}
  ids.forEach(i=>{
   const key=dentalKey(files,i)
   const down=new THREE.Vector3(0,-1,0).transformDirection(bridge.current.camera.matrixWorld)
   const axis=axisFor(objects.current[files[i].url],down)
   const p=fn(next[key]||{...preset("enamel"),axis},axis,i)
   if(p)next[key]=p
   else delete next[key]
  })
  cancel();setCompare(false);change(next)
 }
 function pick(e){
  e.stopPropagation();e.preventDefault()
  if(e.button!==0)return
  try{
   const hit=pickScan(e,bridge,objects,files,visible,source)
   if(samples.length&&samples[0].mesh!==hit.mesh)throw Error("Všechny tři body vyberte na stejném skenu.")
   const list=[...samples,hit]
   if(list.length<mode){collect(list);notify("");return}
   const direction=hit.point.clone().sub(list[0].point)
   if(mode===3&&direction.length()<.1)throw Error("Vyberte incizi dál od krčku.")
   apply((p,axis,i)=>({...p,colors:mode===1?Array(3).fill(hit.hex):list.map(x=>x.hex),axis:mode===1?p.axis:axisFor(objects.current[files[i].url],direction)}))
   notify("Přeneseno · "+list.map(x=>x.hex).join("  "))
  }catch(err){notify(err.message)}
 }
 return <>
 <style>{`
 .cc-dent{position:absolute;z-index:64;top:12px;right:80px;width:min(298px,calc(100% - 96px));box-sizing:border-box;max-height:calc(100% - 24px);overflow:auto;overscroll-behavior:contain;border:1px solid #ffffff21;border-radius:16px;background:#101012f5;color:#f6f6f8;box-shadow:0 12px 48px #0006;backdrop-filter:blur(18px);font:500 12px/1.45 system-ui;padding:14px;scrollbar-width:thin;color-scheme:dark}
 .cc-dent .row{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:6px 0}
 .cc-dent button,.cc-dent select{background:#ffffff09;color:inherit;border:1px solid #ffffff18;cursor:pointer;padding:7px;border-radius:8px;font:inherit;transition:background .18s}
 .cc-dent button:hover,.cc-dent button[aria-pressed=true]{background:#ffffff20;border-color:#ffffff60}
 .cc-dent select{width:100%;margin:4px 0;background:#202023}
 .cc-dent small{display:block;color:#b1b1b8;font-size:11px;margin:6px 0}
 .cc-dent input{accent-color:#e8e8ed;cursor:pointer;min-width:0;margin:0;width:100%;display:block}
 .cc-dent label{font-size:11px;flex:1}
 .cc-dent hr{border:0;border-top:1px solid #ffffff18;margin:12px 0}
 .cc-dent b{font-weight:620;font-size:13px}
 .cc-dent button:disabled{opacity:.45}
 `}</style>
 {mode>0&&<div onPointerDown={pick} style={{position:"absolute",inset:0,zIndex:63,touchAction:"none",cursor:"crosshair"}}/>}
 <section className="cc-dent" style={mobile?{right:8,top:"auto",bottom:8,width:"calc(100% - 16px)",maxHeight:"45%"}:{}} onPointerDown={e=>e.stopPropagation()} onWheel={e=>e.stopPropagation()}>
 <div className="row"><b>Dentální materiály</b><button onClick={close} aria-label="Zavřít materiály">✕</button></div>
 {mode>0?<><b>{mode===1?"Klikněte na sken":(samples.length+1)+" / 3 · "+labels[samples.length]}</b>
 <small>{chosen.label} · Vyberte vzorek na barevném skenu.</small>
 {samples.map((s,i)=><span key={i} style={{color:s.hex}}>● {labels[i]} </span>)}
 <button onClick={cancel}>Zrušit</button></>:<>
 <select aria-label="Soubor nebo složka" value={chosen.key} onChange={e=>{select(e.target.value);cancel();setCompare(false)}}>{options.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select>
 <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:5,marginTop:6}}>
 {Object.entries(presets).map(([id,p])=><button key={id} style={{textAlign:"left"}} aria-pressed={profiles.every(v=>v?.id===id)} onClick={()=>apply((_,axis)=>({...preset(id),axis}))}><span style={{color:p[2]}}>● </span>{p[0]}</button>)}
 </div>
 {current&&<><div className="row"><button aria-pressed={compare} onClick={()=>setCompare(!compare)}>{compare?"Zobrazit úpravy":"Porovnat s originálem"}</button><button onClick={()=>apply(()=>null)}>Obnovit</button></div>
 <small>{compare?"Dočasně vidíte originál celé scény. Uloží se upravené materiály.":"Materiál má přednost před TEX, barvou, drsností a kovovostí v seznamu."}</small></>}
 <hr/><b>Material Match</b>
 <select aria-label="Zdroj barvy" value={source} onChange={e=>setSource(e.target.value)}><option value="">Viditelné barevné skeny</option>{files.map((f,i)=><option key={i} value={f.url}>{f.name}</option>)}</select>
 <div className="row">{[1,3].map(n=><button key={n} style={{flex:1}} onClick={()=>{cancel();start(n);setCompare(false)}}>{n===1?"1 bod · odstín":"3 body · přechod"}</button>)}</div>
 {current&&<>
 <div className="row">{labels.map((l,i)=><label key={l}>{l}<input type="color" value={current.colors[i]} onChange={e=>apply(p=>({...p,colors:p.colors.map((c,j)=>i===j?e.target.value:c)}))}/></label>)}<button title="Obrátit směr pro dolní zuby" onClick={()=>apply(p=>({...p,axis:p.axis.map(v=>-v)}))}>↕</button></div>
 <hr/>
 {channels.map((k,i)=><label key={k}><span className="row">{["Drsnost","Kovovost","Rozptyl světla · SSS","Prosvítání hrany","Lesk"][i]}<span>{profiles.every(p=>p?.[k]===current[k])?Math.round(current[k]*100)+" %":"různé"}</span></span><input type="range" min="0" max="100" value={Math.round(current[k]*100)} onChange={e=>apply(p=>({...p,[k]:+e.target.value/100}))}/></label>)}
 </>}
 </>}
 <small role="status">{message}</small><small>Vizuální simulace bez kalibrace odstínu.</small>
 </section></>
}

