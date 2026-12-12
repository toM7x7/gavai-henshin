'use client';
import {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {buildSuit} from '../../lib/lab/geometry.js';
import {mixSuit,slots,slotForPart} from '../../lib/lab/mix.js';
import {patterns} from '../../lib/lab/patterns.js';

const W=1440,H=846,metre=1/720,distance=1.85;
const keys=Object.keys(slots);
const tab=i=>[461+i*188,109,172,92];
const card=i=>[461+i*314,222,297,414];
const cancel=[461,696,320,108],commit=[803,696,583,108];
const inside=([a,b,w,h],x,y)=>x>=a&&x<a+w&&y>=b&&y<b+h;

// The VR table only receives suit recipes. Avatar bytes remain in the editor.
function createTable(candidates,selection,exit,locks={}){
  const fixed=k=>(k==='head'||k==='shoulders')&&locks[k];
  const scene=new THREE.Scene(),anchor=new THREE.Group();
  scene.background=new THREE.Color(0x030a13);
  scene.add(anchor,new THREE.HemisphereLight(0xecfaff,0x6888aa,1.35));
  const canvas=document.createElement('canvas');
  canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(W*metre,H*metre),
    new THREE.MeshBasicMaterial({map,toneMapped:false}));
  panel.position.set(0,-.14,-distance);anchor.add(panel);
  for(const [color,intensity,x,y,z] of [[0xfff6eb,3,-2,3,1],[0x6bcfff,4,2,1,-3]]){
    const light=new THREE.DirectionalLight(color,intensity);
    light.position.set(x,y,z);anchor.add(light,light.target);
    light.target.position.z=-distance;
  }

  const picks=Object.fromEntries(keys.map(k=>[k,selection?.[k]??0]));
  const textures=new Map(),loader=new THREE.TextureLoader();
  let active='head',recipe,body;
  const samples=[];
  function release(model){
    if(!model)return;
    model.removeFromParent();
    model.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});
  }

  // Compact each visible finish once on selection, never during head motion.
  function display(r,slot,cx,cy,width,height){
    const model=new THREE.Group();
    for(const g of buildSuit(r,true).groups){
      const xyz=[],idx=[],uv=[],rgb=[];
      for(const {part,start,end,first,last} of g.ranges){
        if(slot&&(slotForPart(part)!==slot||part.endsWith('_R')))continue;
        const offset=xyz.length/3-start;
        for(let i=first;i<last;i++)idx.push(g.indices[i]+offset);
        for(let k=start;k<end;k++){
          xyz.push(g.positions[k*3],g.positions[k*3+1],g.positions[k*3+2]);
          if(g.uv)uv.push(g.uv[k*2],g.uv[k*2+1]);
          if(g.tint)rgb.push(g.tint[k*4],g.tint[k*4+1],g.tint[k*4+2]);
        }
      }
      if(!idx.length)continue;
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
      geo.setIndex(idx);geo.computeVertexNormals();
      if(rgb.length)geo.setAttribute('color',new THREE.Uint8BufferAttribute(rgb,3,true));
      if(uv.length)geo.setAttribute('uv',new THREE.Uint16BufferAttribute(uv,2,true));
      if(g.pattern&&!textures.has(g.pattern)){
        const texture=loader.load('data:image/png;base64,'+patterns[g.pattern]);
        texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;
        textures.set(g.pattern,texture);
      }
      const lamp=g.name==='signal',texture=textures.get(g.pattern)??null;
      const material=new THREE.MeshStandardMaterial({
        color:'#'+g.color,map:texture,vertexColors:!!rgb.length,
        emissive:'#'+g.color,emissiveIntensity:lamp ? .5 : .13,emissiveMap:texture,
        roughness:g.rough,metalness:Math.min(.46,g.metal),
      });
      model.add(new THREE.Mesh(geo,material));
    }
    model.rotation.y=slot?-.27:-.13;
    const box=new THREE.Box3().setFromObject(model,true),size=box.getSize(new THREE.Vector3());
    const scale=Math.min(width/size.x,height/size.y,305/size.z)*metre;
    const depth=size.z*scale/2+.012,correction=distance/(distance+depth);
    model.scale.setScalar(scale*correction);
    model.position.set((cx-W/2)*metre,(H/2-cy)*metre,depth)
      .addScaledVector(box.getCenter(new THREE.Vector3()),-scale).multiplyScalar(correction);
    panel.add(model);
    return model;
  }

  function draw(){
    function label(s,x,y,size,color='#c1deeb'){
      ctx.font='600 '+size+'px system-ui, sans-serif';ctx.textAlign='center';
      ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(s,x,y);
    }
    function box([x,y,w,h],selected=false){
      ctx.fillStyle=selected?'#123e49':'#102536';
      ctx.strokeStyle=selected?'#69fff5':'#32516a';ctx.lineWidth=selected?4:2;
      ctx.beginPath();ctx.roundRect(x,y,w,h,18);ctx.fill();ctx.stroke();
    }
    ctx.fillStyle='#061322';ctx.fillRect(0,0,W,H);
    const halo=ctx.createRadialGradient(225,400,5,225,400,335);
    halo.addColorStop(0,'#214b60');halo.addColorStop(1,'#061322');
    ctx.fillStyle=halo;ctx.fillRect(0,0,450,H);
    label('G A V A I   /   S U I T   L A B',225,59,25,'#75e5e4');
    label('標準素体のプレビュー',225,782,26);
    label('部位を選び、使いたい装甲に向けて決定',920,58,34);
    keys.forEach((k,i)=>{
      box(tab(i),active===k);
      label(slots[k]+(fixed(k)?' 固定':'  '+'ABC'[picks[k]]),547+i*188,156,34,
        fixed(k)?'#efcf90':active===k?'#83fff2':'#e0efff');
    });
    if(fixed(active)){
      box([461,222,925,414]);
      label(slots[active]+'は固定中。変更するにはラボで固定を解除',923,580,32,'#efcf90');
    }else candidates.forEach((_,i)=>{
      const selected=picks[active]===i;
      box(card(i),selected);
      label('ABC'[i]+(selected?'   選択中':''),610+i*314,580,34,selected?'#83fff2':'#c1deeb');
    });
    box(cancel);box(commit,true);
    label('取り消す',621,750,38);label('ラボに反映して戻る',1094,750,38,'#8bfff5');
    map.needsUpdate=true;
  }
  function refreshBody(){
    recipe=mixSuit(candidates,picks);
    release(body);
    body=display(recipe,null,225,407,370,632);
  }
  function refreshCards(){
    samples.splice(0).forEach(release);
    if(fixed(active))samples.push(display(candidates[picks[active]],active,923,390,480,274));
    else candidates.forEach((r,i)=>samples.push(display(r,active,610+i*314,392,234,270)));
  }
  function select(x,y){
    if(inside(cancel,x,y))return exit();
    if(inside(commit,x,y))return exit({recipe,picks:{...picks}});
    const k=keys.find((_,i)=>inside(tab(i),x,y));
    const index=candidates.findIndex((_,i)=>inside(card(i),x,y));
    if(k&&active!==k){active=k;refreshCards();draw();}
    if(!fixed(active)&&index>=0&&index!==picks[active]){picks[active]=index;refreshBody();draw();}
  }
  function dispose(){
    textures.forEach(t=>t.dispose());map.dispose();release(scene);
  }
  try{refreshBody();refreshCards();draw();}
  catch(e){dispose();throw e;}
  return {scene,anchor,panel,select,dispose};
}

// Local reference space is anchored once at eye level, not glued to the head.
// Native select events also cover gaze devices with an explicit confirm input.
function controls(renderer,session,table,fail){
  const {scene,panel,anchor}=table;
  const camera=new THREE.PerspectiveCamera(50,1,.05,20);
  const ray=new THREE.Raycaster(),hits=[],targets=[];
  for(let i=0;i<2;i++){
    const beam=new THREE.Line(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),new THREE.Vector3(0,0,-1)]),new THREE.LineBasicMaterial({color:0x87f7ff}));
    const dot=new THREE.Mesh(new THREE.SphereGeometry(.011,10,8),
      new THREE.MeshBasicMaterial({color:0xffbd5b,depthTest:false,depthWrite:false,transparent:true}));
    dot.renderOrder=20;
    scene.add(beam,dot);targets.push({beam,dot});
  }
  function aim(frame,source){
    const pose=frame.getPose(source.targetRaySpace,renderer.xr.getReferenceSpace());
    if(!pose)return null;
    ray.ray.origin.copy(pose.transform.position);
    ray.ray.direction.set(0,0,-1).applyQuaternion(pose.transform.orientation);
    hits.length=0;
    return ray.intersectObject(panel,false,hits)[0];
  }
  let ready=false;
  function pressed({frame,inputSource}){
    if(!ready||session.visibilityState!=='visible')return;
    try{
      const hit=aim(frame,inputSource);
      if(hit)table.select(hit.uv.x*W,(1-hit.uv.y)*H);
    }catch{fail();}
  }
  session.addEventListener('select',pressed);
  renderer.setAnimationLoop((_,frame)=>{
    if(!frame)return;
    try{
      if(!ready){
        const pose=frame.getViewerPose(renderer.xr.getReferenceSpace());
        if(!pose)return;
        const dir=new THREE.Vector3(0,0,-1).applyQuaternion(pose.transform.orientation);
        anchor.position.copy(pose.transform.position);
        anchor.rotation.y=Math.atan2(-dir.x,-dir.z);
        anchor.updateMatrixWorld(true);ready=true;
      }
      targets.forEach(({beam,dot},i)=>{
        const source=session.inputSources[i],hit=source&&aim(frame,source);
        dot.visible=!!hit;beam.visible=!!hit&&source.targetRayMode!=='gaze';
        if(hit){
          dot.position.copy(hit.point);
          beam.position.copy(ray.ray.origin);beam.lookAt(hit.point);beam.rotateY(Math.PI);
          beam.scale.z=hit.distance;
        }
      });
      renderer.render(scene,camera);
    }catch{fail();}
  });
  return ()=>session.removeEventListener('select',pressed);
}

export default function XrFitting({candidates,selection,locks,onApply}){
  const current=useRef(null);
  const [supported,setSupported]=useState(false),[busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    let alive=true;
    if(navigator.xr?.isSessionSupported)navigator.xr.isSessionSupported('immersive-vr')
      .then(ok=>{if(alive)setSupported(ok);}).catch(()=>{});
    return ()=>{
      alive=false;
      const run=current.current;current.current=null;
      run?.close();
    };
  },[]);
  async function begin(){
    if(current.current)return;
    setBusy(true);setError('');
    let renderer,session,table,detach,answer,closing=false,disposed=false;
    const run={close};current.current=run;
    function cleanup(){
      if(disposed)return;
      disposed=true;
      renderer?.setAnimationLoop(null);detach?.();table?.dispose();renderer?.dispose();
      renderer?.forceContextLoss();
      if(current.current===run){
        current.current=null;setBusy(false);
        if(answer)onApply(answer.recipe,answer.picks);
      }
    }
    function close(result){
      if(closing||disposed)return;
      closing=true;answer=result;
      if(session)session.end().then(cleanup,()=>{answer=null;cleanup();});
      else cleanup();
    }
    function fail(){
      if(current.current===run)setError('VR試着台を開けませんでした。ブラウザで続けられます。');
      close();
    }
    try{
      session=await navigator.xr.requestSession('immersive-vr');
      if(current.current!==run){await session.end();return;}
      session.addEventListener('end',()=>queueMicrotask(cleanup),{once:true});
      renderer=new THREE.WebGLRenderer({antialias:true});
      renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');
      renderer.xr.setFramebufferScaleFactor(.85);
      await renderer.xr.setSession(session);
      if(closing||disposed)return;
      table=createTable(candidates,selection,close,locks);
      detach=controls(renderer,session,table,fail);
    }catch{fail();}
  }
  if(!supported)return null;
  return <>
    <button type="button" disabled={busy} onClick={begin}>{busy?'VR試着中':'VRで組み替える（実験）'}</button>
    {error&&<small role="status">{error}</small>}
  </>;
}
