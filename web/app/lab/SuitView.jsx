'use client';
import { useEffect, useRef, useState } from 'react';
import {activation} from '../../lib/lab/recipe';
import * as THREE from 'three';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { armorMeshes, setArmorVisible } from '../../lib/lab/layers';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

function disposeModel(group) {
  if(group) VRMUtils.deepDispose(group);
}

// Poses use the normalized humanoid, exactly as the mirror and XR chamber do.
function pose(vrm,mode,t,brace=0) {
  const h=vrm.humanoid;
  const move=(key,x,y,z)=>h.getNormalizedBoneNode(key)?.rotation.set(x,y,z,'ZXY');
  const wave=mode==='move' ? .5-.5*Math.cos(t*2.2) : 0;
  const rest=mode==='bind'?0:1;
  for(const side of ['left','right']){
    const s=side==='left'?1:-1;
    const lift=side==='left'?wave:wave*.32;
    move(side+'UpperArm',0,-s*.18*wave,s*(-1.22*rest+1.42*lift+.22*brace));
    move(side+'LowerArm',0,-s*(.15*rest+1.05*lift),s*lift*.3);
    move(side+'UpperLeg',side==='right'?-.48*wave:0,0,s*.062*rest);
    move(side+'LowerLeg',side==='right'?.72*wave:0,0,0);
  }
  move('head',-.08*wave+.17*brace,-.32*wave,0);
  move('spine',.06*wave,.18*wave-.10*brace,0);
}

// Generated plates are rigidly weighted. Group adjacent vertices by bone
// once per transformation, leaving skinning, exported bytes and draw count
// intact. Moving in bind space also follows a moving or imported humanoid.
const engagement={
  Foot:0, LowerLeg:.08, UpperLeg:.16, hips:.25, spine:.31,
  Hand:.34, LowerArm:.38, UpperArm:.43, chest:.47, upperChest:.47,
  Shoulder:.54, neck:.60, head:.69,
};

function assemble(armor,vrm,scale){
  const schedule=new Map();
  for(const [part,start] of Object.entries(engagement)){
    for(const side of /^[A-Z]/.test(part)?['left','right']:['']){
      const bone=vrm.humanoid.getRawBoneNode(side+part);
      if(bone)schedule.set(bone,{start,part,side});
    }
  }
  const tracks=[];
  for(const mesh of armor){
    const {position,skinIndex}=mesh.geometry.attributes;
    if(!mesh.skeleton || !skinIndex || !mesh.material.name?.startsWith('lab_'))continue;
    const rest=position.array.slice();
    const runs=[];
    for(let i=0;i<position.count;){
      const first=i,j=skinIndex.getX(i++);
      while(i<position.count && skinIndex.getX(i)===j)i++;
      const cue=schedule.get(mesh.skeleton.bones[j]);
      if(!cue)continue;
      const origin=new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[j].clone().invert());
      const {part,start,side}=cue;
      const signal=mesh.material.name==='lab_signal';
      const offset=signal ? (part==='head' ? .17 : .075) : mesh.material.name==='lab_edge' ? .04 : 0;
      runs.push({first:first*3,end:i*3,origin,start:start+offset,
        length:signal ? .14 : .23,dx:side ? Math.sign(origin.x)*.15*scale : 0,
        dy:(part==='head' ? .15 : .05)*scale});
    }
    tracks.push({position,rest,runs});
  }
  return progress=>{
    for(const {position,rest,runs} of tracks){
      const p=position.array;
      if(progress===1)p.set(rest);
      else for(const {first,end,origin,start,length,dx,dy} of runs){
        const u=THREE.MathUtils.clamp((progress-start)/length,0,1);
        const travel=(1-u)**3;
        const size=THREE.MathUtils.smoothstep(u,0,.55);
        for(let k=first;k<end;k+=3){
          p[k]=origin.x+(rest[k]-origin.x)*size+dx*travel;
          p[k+1]=origin.y+(rest[k+1]-origin.y)*size+dy*travel;
          p[k+2]=origin.z+(rest[k+2]-origin.z)*size;
        }
      }
      position.needsUpdate=true;
    }
  };
}

// One transient line draw for the two orbital arcs and indexing marks.
// The effect lives only in this preview, never in the avatar or XR camera.
function scanRing(){
  const points=[];
  const point=(a,r)=>points.push(r*Math.cos(a),0,r*Math.sin(a));
  for(let i=0;i<96;i++){
    const a=i*Math.PI/48;
    if(i%24<19){point(a,.53);point(a+Math.PI/48,.53);}
    if(i%2===0){point(a,.56);point(a,i%8===0?.62:.58);}
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  const ring=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  }));
  ring.visible=false;
  return ring;
}

export default function SuitView({portraits,model,worn,mode,flash,lighting,onIgnite}) {
  const host=useRef(null), stage=useRef(null);
  const [error,setError]=useState('');
  const settings=useRef({worn,mode});
  useEffect(()=>{
    const el=host.current;
    let renderer;
    try { renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:false}); }
    catch {setError('この端末では3D表示が使えません。GLBは保存できます。');return;}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=.93;
    el.appendChild(renderer.domElement);
    const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(28,1,.05,50);
    const env=new RoomEnvironment(), pmrem=new THREE.PMREMGenerator(renderer);
    const map=pmrem.fromScene(env,.04);
    scene.environment=map.texture;scene.environmentIntensity=.78;
    pmrem.dispose();env.dispose();
    const sky=new THREE.HemisphereLight();
    const lamps=[];
    scene.add(sky);
    for(const [color,power,x,y,z] of [[0xffeddb,2.85,-4,6,4],[0x59caff,4.6,3,3,-3],[0xe7c0a1,2.4,-2,1,-3]]) {
      const lamp=new THREE.DirectionalLight(color,power);
      lamp.position.set(x,y,z);
      scene.add(lamp);lamps.push(lamp);
    }
    const controls=new OrbitControls(camera,renderer.domElement);
    controls.enablePan=false;
    controls.target.set(0,.895,0);
    controls.minDistance=1;controls.maxDistance=8;
    controls.minPolarAngle=.35;controls.maxPolarAngle=2.75;
    function draw() {renderer.render(scene,camera);}
    function aim(angle=0,close=false) {
      if(angle==='mask'){
        controls.target.y=1.60;
        const d=Math.max(1.38,1.08/camera.aspect);
        camera.position.set(0,1.59,d);controls.update();draw();return;
      }
      controls.target.y=close?1.37:.895;
      if(close){
        const d=Math.max(2.04,1.97/camera.aspect);
        camera.position.set(.24*d,1.445,.97*d);
        controls.update();draw();return;
      }
      const d=Math.max(4.16,(settings.current.mode==='bind'?3.92:2.4)/camera.aspect);
      camera.position.set(Math.sin(angle)*d,1.04,Math.cos(angle)*d);
      controls.update();draw();
    }
    const resize=()=>{
      const w=el.clientWidth,h=el.clientHeight;
      if(!w||!h) return;
      camera.aspect=w/h;
      camera.updateProjectionMatrix();
      renderer.setSize(w,h,false);draw();
    };
    resize();aim(.23);
    controls.addEventListener('change',draw);
    const observer=new ResizeObserver(resize);observer.observe(el);
    const glow=new THREE.PointLight(0x65eaff,0,1.5);
    const ring=scanRing();
    scene.add(glow,ring);
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    // Simulate a world with no image-based lighting as well as the lab.
    function relight(name) {
      const [top,bottom,ambient,key,rim,fill]={
        studio:[0xe2ecff,0x8e99b2,1.05,2.85,4.6,2.4],
        night:[0x91b5ff,0x545471,.24,.15,.28,0],
        back:[0xddeaff,0x726791,.31,0,5.5,1.5],
        sun:[0xe4f3ff,0xdfcfc2,2.1,5.7,0,0],
      }[name];
      scene.environment=name==='studio'?map.texture:null;
      sky.color.setHex(top);sky.groundColor.setHex(bottom);sky.intensity=ambient;
      lamps.forEach((lamp,i)=>{lamp.intensity=[key,rim,fill][i];});
      draw();
    }
    const state={scene,draw,aim,glow,last:0,relight};
    let frame;
    state.stop=()=>{
      cancelAnimationFrame(frame);
      state.silence?.();state.silence=null;
      state.assemble?.(1);state.assemble=null;
      glow.intensity=0;ring.visible=false;
      for(const m of state.signals??[])m.emissiveIntensity=1;
    };
    state.refresh=(ignite=false)=>{
      state.stop();
      if(!state.vrm)return;
      const {worn,mode}=settings.current;
      setArmorVisible(state.model,worn);
      if(mode==='bind'||state.pose==='bind')aim();
      state.pose=mode;
      const armor=armorMeshes(state.model);
      const {expression,motif}=state.current.recipe;
      const {duration,peak}=activation[expression];
      state.signals=armor.map(o=>o.material).filter(m=>m.name==='lab_signal' && m.emissive);
      const sweep=ignite && worn && !reduced.matches;
      if(ignite&&worn)state.silence=onIgnite?.({duration,expression,motif,sweep});
      ring.visible=sweep;
      if(sweep) {
        state.assemble=assemble(armor,state.vrm,state.current.scale);
        ring.material.color.copy(glow.color);
      }
      const start=performance.now();
      let then=start;
      function animate(now){
        const elapsed=now-start;
        const progress=THREE.MathUtils.clamp(elapsed/duration,0,1);
        const settle=THREE.MathUtils.clamp((elapsed-.86*duration)/420,0,1);
        const brace=sweep&&mode==='rest'?THREE.MathUtils.smoothstep(progress,0,.4)*(1-THREE.MathUtils.smoothstep(progress,.69,1)):0;
        pose(state.vrm,mode,elapsed/1000,brace);
        if(sweep && ring.visible){
          state.assemble(progress);
          if(progress===1){state.assemble=null;ring.visible=false;}
          ring.position.y=.08+1.67*(1-(1-progress)**1.65);
          ring.rotation.set(.08,progress*Math.PI*(motif==='bolt'?2:1),motif==='moon' ? .45 : 0,'ZXY');
          ring.scale.setScalar(.8+.26*Math.sin(Math.PI*progress));
          ring.material.opacity=Math.sin(Math.PI*progress);
        }
        if(sweep){
          // A single pulse as the visor locks. Never alter exported materials.
          const pulse=peak*Math.sin(Math.PI*settle)**2;
          for(const m of state.signals)m.emissiveIntensity=1+pulse;
          glow.position.set(0,Math.min(ring.position.y,1.60),.48);
          glow.intensity=settle===1?0:1.3*Math.sin(Math.PI*progress)+pulse*.32;
        }
        state.vrm.update(Math.min(.05,(now-then)/1000));
        then=now;draw();
        if(mode==='move'||(sweep&&settle<1))frame=requestAnimationFrame(animate);
      }
      animate(start);
    };
    // Render the three comparison images in one synchronous pass in the
    // existing WebGL context. Only the detached sample scene goes to the
    // comparison canvas. Restore the stage before the browser paints.
    portraits.current=(ctx,samples,view,meshes)=>{
      const viewport=renderer.getViewport(new THREE.Vector4());
      const surface=renderer.domElement,ratio=renderer.getPixelRatio();
      const width=Math.min(320,surface.width,Math.floor(surface.height*5/6));
      if(!width)throw Error('viewport');
      const height=Math.round(width*6/5);
      samples.environment=map.texture;samples.environmentIntensity=.78;
      try{
        renderer.setViewport(0,0,width/ratio,height/ratio);
        meshes.forEach((mesh,i)=>{
          samples.add(mesh);
          renderer.render(samples,view);
          ctx.drawImage(surface,0,surface.height-height,width,height,i*320,0,320,384);
          samples.remove(mesh);
        });
      }finally{
        samples.environment=null;
        renderer.setViewport(viewport);
        draw();
      }
    };
    stage.current=state;
    const stopMotion=()=>{if(reduced.matches)state.refresh();};
    reduced.addEventListener('change',stopMotion);
    return ()=>{
      portraits.current=null;stage.current=null;state.stop();
      reduced.removeEventListener('change',stopMotion);
      observer.disconnect();controls.dispose();
      disposeModel(state.model);
      ring.geometry.dispose();ring.material.dispose();
      map.dispose();renderer.dispose();renderer.domElement.remove();
    };
  },[onIgnite,portraits]);
  useEffect(()=>{
    stage.current?.relight(lighting);
  },[lighting]);
  useEffect(()=>{
    settings.current={worn,mode,flash};
    const state=stage.current;
    if(state?.current===model){
      state.refresh(flash!==state.last);
      state.last=flash;
    }
  },[worn,mode,flash,model]);
  useEffect(()=>{
    const state=stage.current;
    if(!state)return;
    let stale=false;
    const signal=Number.parseInt(model.recipe.light,16);
    setError('');
    const loader=new GLTFLoader();
    loader.register(p=>new VRMLoaderPlugin(p));
    loader.parseAsync(model.glb.buffer,'').then(({scene,userData})=>{
      if(stale){disposeModel(scene);return;}
      const vrm=userData.vrm;
      if(!vrm)throw Error('VRM');
      VRMUtils.rotateVRM0(vrm);
      vrm.scene.scale.setScalar(1/model.scale);
      vrm.scene.updateMatrixWorld(true);
      const anchor=vrm.humanoid.getRawBoneNode('hips').getWorldPosition(new THREE.Vector3());
      vrm.scene.position.set(-anchor.x,.935-anchor.y,-anchor.z);
      state.stop();
      state.vrm=vrm;
      if(state.model){state.scene.remove(state.model);disposeModel(state.model);}
      state.model=scene;state.current=model;
      state.scene.add(scene);
      state.glow.color.setHex(signal);
      state.refresh(settings.current.flash!==state.last);
      state.last=settings.current.flash;
      host.current.dataset.loaded=String(model.stats.bytes);
    }).catch(()=>{if(!stale){state.stop();state.vrm=null;
      if(state.model){state.scene.remove(state.model);disposeModel(state.model);state.model=null;}
      setError('VRMを表示できません。素体を戻して試してください。');}});
    return ()=>{stale=true;};
  },[model]);
  return <>
    <div className="viewport" ref={host} aria-label="スーツの3Dプレビュー">{error && <p role="alert">{error}</p>}</div>
    <div className="angles">{[['正面',0],['斜め',.58],['側面',Math.PI*.5],['背面',Math.PI],['胸像',null],['顔','mask']].map(([name,a])=>
      <button key={name} onClick={()=>stage.current?.aim(a,a===null)}>{name}</button>)}</div>
  </>;
}
