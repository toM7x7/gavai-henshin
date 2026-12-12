'use client';
import {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {makeModel} from '../../lib/lab/model';
import {slots,family} from '../../lib/lab/mix';
import XrFitting from './XrFitting';

const letters=['A','B','C'];
const names={
  head:{lamellar:'双眼',aero:'一文字',carapace:'複眼'},
  shoulders:{lamellar:'重ね板',aero:'翼',carapace:'甲殻'},
  torso:{lamellar:'結晶',aero:'斜光',carapace:'双殻'},
  arms:{lamellar:'暁',aero:'雷光',carapace:'月蝕'},
  legs:{lamellar:'稜線',aero:'光帯',carapace:'外殻'},
};

// Use only generated armor here, even when the wearer imports their own avatar.
function Portraits({candidates,portraits}) {
  const canvas=useRef(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let cancelled=false;
    const ctx=canvas.current.getContext('2d');
    const scene=new THREE.Scene();
    const camera=new THREE.OrthographicCamera(-.5,.5,.6,-.6,.05,10);
    camera.position.set(.38,1.39,3);camera.lookAt(0,1.31,0);
    const sky=new THREE.HemisphereLight(0xe4f4ff,0x8ba6ce,1.4);
    const sun=new THREE.DirectionalLight(0xffe8cf,2.9);
    sun.position.set(-2,4,3);
    const rim=new THREE.DirectionalLight(0x81e8ff,4.8);
    rim.position.set(3,4,-4);
    scene.add(sky,sun,rim);
    async function render(){
      const meshes=[];
      try{
        const loader=new GLTFLoader();
        for(const r of candidates){
          if(cancelled)return;
          const {scene:mesh}=await loader.parseAsync(makeModel(r).glb.buffer,'');
          meshes.push(mesh);
        }
        if(cancelled)return;
        ctx.clearRect(0,0,960,384);
        portraits.current(ctx,scene,camera,meshes);
      }catch{if(!cancelled)setFailed(true);}
      finally{
        const maps=new Set();
        for(const mesh of meshes)mesh.traverse(o=>{
          if(!o.isMesh)return;
          o.geometry.dispose();
          for(const m of [o.material.map,o.material.emissiveMap])if(m)maps.add(m);
          o.material.dispose();
        });
        for(const m of maps){m.dispose();m.image?.close?.();}
      }
    }
    const id=requestAnimationFrame(render);
    return ()=>{cancelled=true;cancelAnimationFrame(id);};
  },[candidates,portraits]);
  return failed?<small>比較画像を表示できません。下のボタンで試着できます。</small>:
    <canvas className="portraits" ref={canvas} width="960" height="384" aria-label="標準体型の装甲見本。左からA案、B案、C案"/>;
}

export default function PartsBench({portraits,candidates,selection,locks,setSelection,onApply,onCancel,helmet}){
  const chooseAll=i=>setSelection(Object.fromEntries(Object.keys(slots).map(key=>[key,i])));
  const fixed=key=>locks[key]&&['head','shoulders'].includes(key);
  return <section className="parts" aria-label="パーツの組み替え">
    <div className="line"><h1>装甲を組む</h1><button onClick={onCancel}>取り消す</button></div>
    <p>列を選んで一式を試着。部位ごとに好きな形を組み合わせられます。</p>
    <div className="samples3">
      <Portraits candidates={candidates} portraits={portraits}/>
      <div className="triplet">{letters.map((letter,i)=>
        <button key={letter} onClick={()=>chooseAll(i)}
          aria-pressed={Object.keys(slots).every(k=>fixed(k)||selection[k]===i)}>
          {letter}案 一式
        </button>)}</div>
    </div>
    <div className="picks">
      {Object.entries(slots).map(([key,title])=>
        <div key={key} className="pickRow" role="group" aria-label={title+'の選択'}>
          <span>{title}</span>
          {fixed(key)?<small>固定中　{names[key][family(candidates[0],key)]}</small>:
            candidates.map((r,i)=><button key={letters[i]} aria-pressed={selection[key]===i}
              aria-label={title+'に'+letters[i]+'案を選ぶ'}
              onClick={()=>setSelection({...selection,[key]:i})}>
              <b>{letters[i]}</b>{names[key][family(r,key)]}
            </button>)}
        </div>)}
    </div>
    {!helmet&&<small>ヘルメットは非表示です。確定後「形・色・ヘルメットを調整」で表示できます。</small>}
    <small>見本は標準体型。配色と全体の寸法をそろえています。</small>
    <button className="download" onClick={()=>onApply()}>この組み合わせで蒸着</button>
    <XrFitting locks={locks} candidates={candidates} selection={selection} onApply={onApply}/>
  </section>;
}
