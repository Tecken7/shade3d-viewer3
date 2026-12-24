"use client"
import React,{useEffect,useRef,useState} from "react"
import * as THREE from "three"
import {useThree} from "@react-three/fiber"

// Artistic approximations for preview only. All colors stored as sRGB swatches.
const presets={
 match:["Material Match","#d8c8ae","#e7dac0","#ced1cd",.30,0,.42,.42,.36],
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
  if(row.enabled===false)p.enabled=false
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
 if(!mat?.isMeshStandardMaterial||!profile||profile.enabled===false)return
 const prev=mat.onBeforeCompile,cache=mat.customProgramCacheKey,base=cache.call(mat)
 const rough=mat.roughness,metal=mat.metalness
 const axis=new THREE.Vector3().fromArray(profile.axis)
 const span=projectedRange(mesh.geometry,axis)
 const [a,b,c]=profile.colors.map(hex=>new THREE.Color(hex))
 if(profile.id!=="match"){mat.roughness=profile.r;mat.metalness=profile.m}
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
  root?.traverseVisible(mesh=>{if(mesh.isMesh&&(mesh.userData._originalColors||mesh.geometry?.attributes?.color))meshes.push(mesh)})
 })
 const hit=ray.intersectObjects(meshes,false)[0]
 if(!hit)throw Error("Tady není barevný sken. Zapněte viditelnost čelisti s barvami a klikněte na její povrch.")
 const sample=scanSample(hit)
 return {...sample,mesh:hit.object,local:hit.object.worldToLocal(hit.point.clone())}
}
function axisFor(obj,direction){
 const mesh=obj?.isMesh?obj:obj?.getObjectByProperty("isMesh",true)
 if(!mesh)return [0,-1,0]
 mesh.updateWorldMatrix(true,false)
 return direction.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).transpose()).normalize().toArray()
}


const zones=["Krček","Tělo","Incize"]
const hosts=["https://www.arthetic.cz","https://arthetic.cz"]
export function useMatch(files,settings,change,objects,bridge,colors,blocked){
 const [job,setJob]=useState(null),serial=useRef(0),origin=useRef(null)
 const keys=files.map((f,i)=>dentalKey(files,i))
 const signature=JSON.stringify(keys)
 const rows=keys.map(k=>settings[k]?.enabled===false?null:settings[k]?.colors||null)
 const send=to=>window.parent.postMessage({type:"CC_MATCH_STATE",rows},to)
 useEffect(()=>{if(origin.current)send(origin.current)},[settings,signature])
 useEffect(()=>{setJob(null)},[signature,blocked])
 function apply(ids,fn,mode=false){
  const down=new THREE.Vector3(0,-1,0)
  if(bridge.current)down.transformDirection(bridge.current.camera.matrixWorld)
  const axes=ids.map(i=>axisFor(objects.current[files[i].url],down))
  change(old=>{
   const next={...old}
   ids.forEach((i,j)=>{
    if(mode==="solid"&&!old[keys[i]])return
    const color=colors[i]||"#e7dac0"
    const p=fn(old[keys[i]]||{...preset("match"),axis:axes[j],colors:[color,color,color]},i)
    if(p)next[keys[i]]={...p,id:mode?p.id:"match",enabled:mode!=="solid"}
    else delete next[keys[i]]
   })
   return next
  })
 }
 function action(ids,op,index,hex){
  if(!Array.isArray(ids)||!ids.length||!ids.every(i=>Number.isInteger(i)&&files[i]))return
  if(op==="pick"){
   setJob({ids,serial:++serial.current,blocked})
   return
  }
  setJob(null)
  if(op==="solid"||op==="match")apply(ids,p=>p,op)
  if(op==="reset")apply(ids,()=>null)
  if(op==="flip")apply(ids,p=>({...p,axis:p.axis.map(v=>-v)}))
  if(op==="color"&&[0,1,2].includes(index)&&/^#[0-9a-f]{6}$/i.test(hex))
   apply(ids,p=>({...p,colors:p.colors.map((c,j)=>index===j?hex:c)}))
 }
 useEffect(()=>{
  function receive(e){
   if(e.source!==window.parent||window.parent===window||!hosts.includes(e.origin)||e.data?.type!=="CC_MATCH")return
   origin.current=e.origin
   const {ids,op,index,hex}=e.data
   if(op==="read")send(e.origin)
   else action(ids,op,index,hex)
  }
  window.addEventListener("message",receive)
  return ()=>window.removeEventListener("message",receive)
 })
 return {files,rows,colors,action,job,close:()=>setJob(null),finish:(samples)=>{
  const direction=samples[2].point.clone().sub(samples[0].point)
  apply(job.ids,(p,i)=>({...p,colors:samples.map(x=>x.hex),axis:axisFor(objects.current[files[i].url],direction)}))
  setJob(null)
 }}
}
const btn={background:"#ffffff09",color:"#eee",border:"1px solid #ffffff20",borderRadius:7,font:"600 11px system-ui",padding:"6px 9px",cursor:"pointer"}
export function matchFill(match,ids,base){
 const row=match.rows[ids[0]]
 return row&&ids.every(i=>match.rows[i])?"linear-gradient(180deg,"+row.join(",")+")":base
}
export function MatchRow({match,ids,Picker,children,onSolid}){
 const [zone,setZone]=useState(null)
 const base=match.colors[ids[0]]||"#e7dac0"
 const row=ids.map(i=>match.rows[i]).find(Boolean)
 const active=ids.every(i=>match.rows[i])
 const mixed=!!row&&!active
 function choose(mode){
  setZone(null)
  if(mode==="solid")onSolid?.()
  match.action(ids,mode)
 }
 return <div style={{margin:"8px 0",font:"500 11px system-ui",color:"#bbb"}}>
 <div role="group" aria-label="Režim barvy" style={{position:"relative",display:"flex",background:"#ffffff07",border:"1px solid #ffffff14",borderRadius:10,padding:3,marginBottom:8}}>
 <span aria-hidden style={{position:"absolute",left:3,top:3,bottom:3,width:"calc(50% - 3px)",borderRadius:7,background:"#ffffff19",boxShadow:"inset 0 0 0 1px #ffffff12",opacity:mixed?0:1,transform:active?"translateX(100%)":"translateX(0)",transition:"transform .28s cubic-bezier(.2,.8,.2,1), opacity .18s"}}/>
 {["Solid Color","Material Match"].map((l,i)=><button type="button" key={l} aria-pressed={!mixed&&active===!!i} onClick={()=>choose(i?"match":"solid")} style={{...btn,position:"relative",flex:1,padding:"7px 0",border:0,background:"none",color:!mixed&&active===!!i?"#fff":"#aaa"}}>{l}</button>)}
 </div>
 {mixed?<div style={{marginBottom:7}}>Různé režimy ve složce</div>:!active?children:<>
 <div style={{display:"flex",gap:5,alignItems:"center"}}>
 <button type="button" style={{...btn,flex:1}} onClick={()=>{setZone(null);match.action(ids,"pick")}}>Ze skenu</button>
 {row&&<><button type="button" style={btn} title="Obrátit směr" onClick={()=>match.action(ids,"flip")}>↕</button><button type="button" style={btn} onClick={()=>{setZone(null);match.action(ids,"reset")}}>Obnovit</button></>}
 </div>
 <div style={{display:"flex",gap:7,margin:"7px 0 9px"}}>{zones.map((l,i)=>
  <button type="button" key={l} aria-pressed={zone===i} onClick={()=>setZone(zone===i?null:i)}
   style={{flex:1,minWidth:0,padding:0,border:0,background:"none",cursor:"pointer",textAlign:"left",font:"inherit",color:zone===i?"white":"#bbb"}}>
   {l}<span style={{display:"block",marginTop:5,height:20,borderRadius:7,background:row?.[i]||base,boxShadow:"inset 0 0 0 1px #ffffff25",outline:zone===i?"1px solid #fff":"1px solid transparent",outlineOffset:2,transition:"outline-color .18s"}}/>
  </button>)}</div>
 {zone!==null&&<Picker key={zone} value={row?.[zone]||base} onChange={hex=>match.action(ids,"color",zone,hex)}/>}
 </>}
 </div>
}

export function MatchPicker({match,objects,visible,bridge}){
 const [samples,set]=useState([]),[error,warn]=useState(""),[edit,select]=useState(null)
 const drag=useRef(null),dots=useRef([]),surface=useRef(null)
 const idx=edit??samples.length
 useEffect(()=>{
  const key=e=>{if(e.key==="Escape")match.close()}
  window.addEventListener("keydown",key)
  return ()=>window.removeEventListener("keydown",key)
 },[])
 useEffect(()=>{
  let frame
  function move(){
   frame=requestAnimationFrame(move)
   if(!bridge.current||!surface.current)return
   const {canvas,camera}=bridge.current,r=canvas.getBoundingClientRect(),box=surface.current.getBoundingClientRect()
   samples.forEach((s,i)=>{
    const el=dots.current[i]
    if(!el)return
    const v=s.mesh.localToWorld(s.local.clone()).project(camera)
    el.style.transform="translate(-50%,-50%) translate("+(r.left-box.left+(v.x+1)*r.width/2)+"px,"+(r.top-box.top+(1-v.y)*r.height/2)+"px)"
    el.style.visibility=Math.abs(v.z)<=1?"visible":"hidden"
   })
  }
  move()
  return ()=>cancelAnimationFrame(frame)
 },[samples])
 function place(e,n){
  if(n>2||match.job.blocked)return
  try{
   if(!bridge.current)throw Error("Počkejte na načtení scény.")
   const hit=pickScan(e,bridge,objects,match.files,visible,"")
   if(samples.some((s,j)=>j!==n&&s.point.distanceTo(hit.point)<.05))throw Error("Body musí být od sebe dál.")
   const next=[...samples];next[n]=hit
   set(next);select(null);warn("")
  }catch(err){warn(err.message)}
 }
 function end(e){
  const d=drag.current
  if(!d||d.id!==e.pointerId)return
  drag.current=null
  if(d.marker&&!d.moved){select(d.n);warn("");return}
  place(e,d.n)
 }
 const title=match.job.blocked?"Nejdřív ukončete analýzu nebo úpravu modelu.":idx<3?(idx+1)+" / 3 · "+zones[idx]+" — klikněte na barevný sken":"Přetáhněte body pro doladění"
 return <>
 <div ref={surface} style={{position:"absolute",inset:0,zIndex:63,touchAction:"none",cursor:idx===3?"default":"crosshair"}}
 onPointerDown={e=>{
   if(e.button!==0||drag.current)return
   e.preventDefault();e.stopPropagation()
   const marker=e.target.closest("[data-zone]")
   const n=marker?Number(marker.dataset.zone):idx
   if(n>2)return
   drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,n,marker}
   e.currentTarget.setPointerCapture(e.pointerId)
 }}
 onPointerMove={e=>{
  const d=drag.current
  if(!d?.marker||d.id!==e.pointerId||Math.hypot(e.clientX-d.x,e.clientY-d.y)<2)return
  d.moved=true
  if(e.timeStamp-(d.last||0)>45){place(e,d.n);d.last=e.timeStamp}
 }}
 onPointerUp={end} onPointerCancel={()=>drag.current=null}
 onWheel={e=>{const c=bridge.current?.canvas;if(c)c.dispatchEvent(new WheelEvent("wheel",{clientX:e.clientX,clientY:e.clientY,deltaY:e.deltaY,deltaMode:e.deltaMode,bubbles:true,cancelable:true}))}}>
 {samples.map((s,i)=><span key={i} data-zone={i} ref={el=>dots.current[i]=el} title={zones[i]+" · "+s.hex} style={{position:"absolute",top:0,left:0,width:18,height:18,display:"grid",placeItems:"center",font:"bold 11px system-ui",color:"white",textShadow:"0 1px 3px black,0 0 2px black",border:"2px solid white",borderRadius:"50%",boxShadow:"0 1px 6px #000b,inset -3px -4px 5px #0006",background:"radial-gradient(circle at 30% 20%,white,transparent 42%),"+s.hex,pointerEvents:samples.length===3?"auto":"none",cursor:"grab",userSelect:"none"}}>{i+1}</span>)}
 </div>
 <div style={{position:"absolute",zIndex:65,left:"50%",transform:"translateX(-50%)",top:12,border:"1px solid #ffffff26",borderRadius:14,background:"#111115f5",boxShadow:"0 8px 32px #0007",padding:12,width:"min(370px,88%)",textAlign:"center",font:"500 12px/1.5 system-ui",color:"#eee"}}>
 <div role="status">{title}</div>
 {error&&<div role="alert" style={{color:"#ffb595"}}>{error}</div>}
 <div style={{display:"flex",gap:5,margin:"8px 0"}}>{zones.map((l,i)=><button type="button" key={l} disabled={i>samples.length} style={{...btn,flex:1,borderColor:i===idx?"#91b5ff":"#ffffff22",opacity:i>samples.length?.5:1}} onClick={()=>{select(i);warn("")}}><span style={{color:samples[i]?.hex||"#777"}}>{samples[i]?"●":"○"}</span> {l}</button>)}</div>
 <div style={{display:"flex",gap:5,justifyContent:"center"}}>
 <button type="button" style={btn} onClick={match.close}>Zrušit</button>
 {samples.length>0&&<button type="button" style={btn} onClick={()=>{set(samples.slice(0,-1));select(null);warn("")}}>Zpět</button>}
 {samples.length===3&&<button type="button" style={{...btn,background:"#406ce6"}} onClick={()=>match.finish(samples)}>Použít</button>}
 </div></div></>
}

