// VRM 1.0 mannequin or an existing VRM 0.x / 1.0 avatar. All calculations
// use glTF rest-space metres. Imported bone rotations stay intact.
import { Matrix4, Quaternion, Vector3 } from 'three';
import {appendPatterns} from './finish.js';
import { buildSuit } from './geometry.js';
import { surface, suitMaterial, pack } from './model.js';
import { encode, decode } from './recipe.js';

const vec=(...xyz)=>new Vector3(...xyz);
const rounded=n=>(n+3)&~3;
const arrays=['nodes','accessors','bufferViews','meshes','materials','skins'];
const texturedArrays=[...arrays,'images','textures','samplers'];
const invalid=()=>{throw new Error('単一ファイルの人型VRM（0.x / 1.0）を選んでください。');};
const sides=['left','right'];
const baseScene=doc=>doc.scenes[doc.scene??0];

function mannequin() {
  const bones={},nodes=[],points={};
  function bone(name,parent,x,y,z=0) {
    const id=nodes.length;
    const pos=vec(x,y,z);
    points[name]=pos;
    bones[name]={node:id};
    nodes.push({name,translation:pos.clone().sub(points[parent]||vec()).toArray()});
    if(parent)(nodes[bones[parent].node].children??=[]).push(id);
  }
  bone('hips',null,0,.935);
  bone('spine','hips',0,1.035);
  bone('chest','spine',0,1.19);
  bone('upperChest','chest',0,1.315);
  bone('neck','upperChest',0,1.45);
  bone('head','neck',0,1.518);
  for(const side of sides) {
    const s=side==='left'?1:-1;
    bone(side+'Shoulder','upperChest',s*.096,1.35);
    bone(side+'UpperArm',side+'Shoulder',s*.211,1.35);
    bone(side+'LowerArm',side+'UpperArm',s*.492,1.35);
    bone(side+'Hand',side+'LowerArm',s*.776,1.35);
    bone(side+'UpperLeg','hips',s*.102,.915);
    bone(side+'LowerLeg',side+'UpperLeg',s*.102,.505,.009);
    bone(side+'Foot',side+'LowerLeg',s*.102,.113,-.012);
    bone(side+'Toes',side+'Foot',s*.102,.042,.117);
  }
  return {asset:{version:'2.0',generator:'GAVAI SUIT LAB'},scene:0,scenes:[{nodes:[0]}],
    nodes,meshes:[],materials:[],skins:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}],
    extensionsUsed:['VRMC_vrm'],extensions:{VRMC_vrm:{specVersion:'1.0',
      meta:{name:'GAVAI',authors:['GAVAI SUIT LAB'],licenseUrl:'https://vrm.dev/licenses/1.0/',
        modification:'allowModification'},humanoid:{humanBones:bones},firstPerson:{meshAnnotations:[]}}}};
}

// Re-open a suit by removing only the append-only overlay we wrote. Avoid
// doubling armour and textures every time a user changes the design.
export function openAvatar(buffer) {
  if(buffer.byteLength>100*1024*1024)throw Error('VRMは100MBまでです。');
  const view=new DataView(buffer),u=i=>view.getUint32(i,true);
  if(buffer.byteLength<28||u(0)!==0x46546c67||u(4)!==2||u(8)!==buffer.byteLength||u(16)!==0x4e4f534a)invalid();
  const end=20+u(12);
  if(end+8>buffer.byteLength||u(end+4)!==0x004e4942||end+8+u(end)!==buffer.byteLength)invalid();
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,end-20)));
  if(!doc.extensions?.VRMC_vrm && !doc.extensions?.VRM)invalid();
  if(doc.buffers?.length!==1||doc.buffers[0].uri!=null||doc.images?.some(i=>i.uri!=null))invalid();
  if(!doc.nodes?.length||doc.nodes.length>10000||doc.buffers[0].byteLength>u(end))invalid();
  let length=doc.buffers[0].byteLength;
  const prev=doc.asset?.extras?.gavaiWear;
  let recipe=null;
  if(prev) {
    recipe=decode(prev.code);
    if(!(Number.isFinite(prev.fit)&&prev.fit>=.85&&prev.fit<=1.35&&typeof prev.helmet==='boolean'))invalid();
    if(prev.assisted!==undefined && typeof prev.assisted!=='boolean')invalid();
    if(prev.builtIn)return {recipe,assisted:prev.assisted??false,builtIn:true,fit:Math.round(prev.fit*100),helmet:prev.helmet};
    for(const name of recipe.edition>=4?texturedArrays:arrays) {
      const n=prev.counts?.[name];
      if(!Number.isInteger(n)||n<0||!Array.isArray(doc[name])||n>doc[name].length)invalid();
      if(n===0 && !arrays.includes(name))delete doc[name];
      else doc[name].length=n;
    }
    if(!Number.isInteger(prev.length)||prev.length<=0||prev.length>length)invalid();
    length=prev.length;
    doc.buffers[0].byteLength=length;
    baseScene(doc).nodes=baseScene(doc).nodes.filter(i=>i<doc.nodes.length);
    const props=doc.extensions.VRM?.materialProperties;
    if(props)props.length=doc.materials.length;
    delete doc.asset.extras.gavaiWear;
  }
  const bin=new Uint8Array(buffer,end+8,length);
  const result={doc,bin,recipe,assisted:prev?(prev.assisted??false):undefined,fit:prev?Math.round(prev.fit*100):undefined,helmet:prev?.helmet};
  readBones(doc);
  return result;
}

function readBones(doc) {
  const matrix=new Map();
  function visit(id,parent,depth) {
    const n=doc.nodes[id];
    if(!n||matrix.has(id)||depth>180)invalid();
    const local=n.matrix?new Matrix4().fromArray(n.matrix):
      new Matrix4().compose(vec(...(n.translation||[])),new Quaternion(...(n.rotation||[0,0,0,1])),vec(...(n.scale||[1,1,1])));
    const world=parent.clone().multiply(local);
    matrix.set(id,world);
    for(const child of n.children||[])visit(child,world,depth+1);
  }
  for(const id of baseScene(doc).nodes)visit(id,new Matrix4(),0);
  const legacy=!doc.extensions.VRMC_vrm;
  const human=(legacy?doc.extensions.VRM:doc.extensions.VRMC_vrm).humanoid.humanBones;
  const entries=legacy?human.map(({bone,node})=>[bone,node]):Object.entries(human).map(([key,b])=>[key,b.node]);
  const ids=new Map(entries);
  const names=['hips','spine','chest','upperChest','neck','head',...sides.flatMap(side=>
    ['Shoulder','UpperArm','LowerArm','Hand','UpperLeg','LowerLeg','Foot'].map(b=>side+b))];
  const joints=[],inverse=[],index={},points={};
  for(const name of names) {
    const id=ids.get(name), world=matrix.get(id);
    if(!world&&['upperChest','chest','neck','leftShoulder','rightShoulder'].includes(name))continue;
    if(!world||Math.abs(world.determinant())<1e-9)invalid();
    index[name]=joints.length;
    joints.push(id);
    inverse.push(...world.clone().invert().elements);
    points[name]=vec().setFromMatrixPosition(world);
  }
  const dir=points.leftUpperArm.x>points.rightUpperArm.x?1:-1;
  const scale=(points.head.y-(points.leftFoot.y+points.rightFoot.y)/2)/1.405;
  if(!Number.isFinite(scale)||scale<=0||scale>10)invalid();
  return {legacy,joints,index,points,scale,dir,inverse:new Float32Array(inverse)};
}

// Each plate is rigid. Only the flexible sleeve and inner leg blend across
// joints. Fit their longitudinal axes independently of the plate thickness.
function fitter(rig,recipe,fit) {
  const {points:p,index,dir,scale}=rig;
  const refX=.24+.039*recipe.bulk/100;
  const shoulderWidth=p.leftUpperArm.distanceTo(p.rightUpperArm);
  const width=Math.min(1.13,Math.max(.82,shoulderWidth/(.422*scale)));
  const up=p.upperChest?'upperChest':p.chest?'chest':'spine';
  const chest=p.chest?'chest':'spine';
  const neck=p.neck?'neck':up;
  const transforms={};
  function segment(key,start,end,from,to) {
    const a=end.clone().sub(start), b=p[to].clone().sub(p[from]);
    const stretch=b.length()/a.length();
    if(!Number.isFinite(stretch)||stretch<.01)invalid();
    a.normalize();b.normalize();
    const q=new Quaternion().setFromUnitVectors(a,b);
    transforms[key]=(v,thickness)=>{
      v.sub(start);
      const along=v.dot(a);
      return v.multiplyScalar(thickness).addScaledVector(a,along*(stretch-thickness)).applyQuaternion(q).add(p[from]);
    };
  }
  for(const side of sides){
    const s=side==='left'?dir:-dir;
    const upper=vec(s*refX,1.34,0), elbow=vec(s*(refX+.09),1.067,.002);
    const wrist=vec(s*(refX+.156),.804,.044);
    const hip=vec(s*.089,.915,0), knee=vec(s*.136,.505,0), ankle=vec(s*.166,.113,-.012*dir);
    wrist.z*=dir;elbow.z*=dir;
    segment(side+'UpperArm',upper,elbow,side+'UpperArm',side+'LowerArm');
    segment(side+'LowerArm',elbow,wrist,side+'LowerArm',side+'Hand');
    segment(side+'UpperLeg',hip,knee,side+'UpperLeg',side+'LowerLeg');
    segment(side+'LowerLeg',knee,ankle,side+'LowerLeg',side+'Foot');
  }
  const torsoH=(p.head.y-p.hips.y)/.583;
  const upperCenter=p.leftUpperArm.clone().lerp(p.rightUpperArm,.5);
  return (v,part,inner)=>{
    const y=v.y;
    v.x*=dir;v.z*=dir;
    const radius=scale*(inner?1:fit);
    const [piece,id]=part.split('_');
    let bone,other,weight=0;
    if(id) {
      const side=id==='L'?'left':'right';
      const s=side==='left'?dir:-dir;
      if(piece==='shoulder') {
        bone=(side+'Shoulder') in index?side+'Shoulder':side+'UpperArm';
        v.sub(vec(s*refX,1.34,0)).multiplyScalar(radius);
        v.x+=s*.025*scale;
        v.add(p[side+'UpperArm']);
      } else if(piece==='boot'||piece==='foot') {
        bone=side+'Foot';
        v.sub(vec(.166*s,.113,-.012*dir)).multiplyScalar(radius).add(p[bone]);
        if(y<.113)v.y=p[bone].y*y/.113;
      } else {
        const arm=['shoulder','arm','forearm','hand'].includes(piece);
        const upper=side+(arm?'UpperArm':'UpperLeg');
        const lower=side+(arm?'LowerArm':'LowerLeg');
        const low=['forearm','hand','shin','knee'].includes(piece);
        const curve=inner && (piece==='arm'||piece==='thigh');
        bone=low?lower:upper;
        if(curve) {
          const mid=arm?1.067:.505;
          weight=Math.max(0,Math.min(1,(mid+.06-y)/.12));
          const next=transforms[lower](v.clone(),radius);
          transforms[upper](v,radius).lerp(next,weight);
          other=lower;
        } else {
          transforms[bone](v,radius);
          if(piece==='hand')bone=side+'Hand';
        }

      }
    } else if(piece==='helmet'||piece==='innerHead') {
      bone='head';
      v.y-=1.518;
      v.multiplyScalar(radius).add(p.head);
    } else {
      if(piece==='neck')bone=neck;
      else if(piece==='core')bone=inner?(y<1?'hips':y<1.18?'spine':y<1.31?chest:up):'spine';
      else bone=piece==='belt'?'hips':up;
      const t=Math.max(0,Math.min(1,(y-.935)/.415));
      v.x=v.x*radius*width+p.hips.x*(1-t)+upperCenter.x*t;
      v.z=v.z*radius+p.hips.z*(1-t)+upperCenter.z*t;
      v.y=p.hips.y+(y-.935)*torsoH;
    }
    return [index[bone],index[other]??0,weight];
  };
}

export function makeVrm(options,source=null,{fit=1,helmet=true,assisted=true}={}) {
  if(!Number.isFinite(fit)||fit<.85||fit>1.35)throw Error('fit');
  const {groups,recipe}=buildSuit(options,true);
  const builtIn=!source?.doc;
  const doc=builtIn?mannequin():structuredClone(source.doc);
  const rig=readBones(doc);
  const apply=fitter(rig,recipe,fit);
  const chunks=[];
  let bytes=0;
  if(!builtIn) {
    chunks.push({at:0,data:source.bin});
    bytes=rounded(source.bin.length);
  } else doc.extensions.VRMC_vrm.meta.name='GAVAI '+recipe.style;
  const counts={};
  const compact=recipe.edition>=4;
  for(const name of compact?texturedArrays:arrays)counts[name]=(doc[name]??=[]).length;
  if(compact)appendPatterns(doc,groups,data=>{
    const index=doc.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:data.byteLength})-1;
    chunks.push({at:bytes,data});
    bytes+=rounded(data.byteLength);
    return index;
  });
  doc.asset.extras={...doc.asset.extras,gavaiWear:{builtIn,code:encode(recipe),counts,
    length:source?.bin?.length||0,fit,helmet,assisted}};
  function add(array,type,size,target,extra={}) {
    const bufferView=doc.bufferViews.length;
    doc.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:array.byteLength,...(target?{target}:{})});
    chunks.push({at:bytes,data:new Uint8Array(array.buffer)});
    bytes+=rounded(array.byteLength);
    return doc.accessors.push({bufferView,componentType:array instanceof Uint8Array?5121:
      array instanceof Uint16Array?5123:5126,count:array.length/size,type,...extra})-1;
  }
  const skin=doc.skins.push({joints:rig.joints,inverseBindMatrices:add(rig.inverse,'MAT4',16)})-1;
  const body=[],armor=[];
  let triangles=0;
  for(const group of groups){
    const material=doc.materials.push(suitMaterial(group,assisted,'lab_'))-1;
    doc.extensions.VRM?.materialProperties?.push({name:'lab_'+group.name,
      shader:'VRM_USE_GLTFSHADER',renderQueue:-1,floatProperties:{},vectorProperties:{},
      textureProperties:{},keywordMap:{},tagMap:{}});
    for(const inner of [false,true]){
      if(inner&&!builtIn)continue;
      const positions=[],indices=[],joint=[],weights=[],tint=[],uv=[];
      for(const {part,start,end,first,last} of group.ranges){
        const base=group.name==='undersuit' && part!=='belt' && !part.startsWith('boot_');
        if(base!==inner || (!helmet&&part==='helmet'))continue;
        const shift=positions.length/3-start;
        for(let k=start;k<end;k++) {
          const v=vec().fromArray(group.positions,k*3);
          const [a,b,t]=apply(v,part,inner);
          if(a==null)invalid();
          positions.push(v.x,v.y,v.z);
          if(group.tint){const c=group.tint[4*k];tint.push(c,c,c,255);}
          if(group.uv)uv.push(group.uv[2*k],group.uv[2*k+1]);
          // Each vertex has at most two influences. Round once and take the
          // complement so normalized weights always sum to exactly 65535.
          const total=compact?65535:1,w=compact?Math.round(t*total):t;
          joint.push(w===total?0:a,w===0?0:b,0,0);
          weights.push(total-w,w,0,0);
        }
        for(let i=first;i<last;i++)indices.push(group.indices[i]+shift);
      }
      if(!indices.length)continue;
      const {p,n,min,max,idx}=surface({positions,indices});
      triangles+=idx.length/3;
      (inner?body:armor).push({attributes:{
        POSITION:add(p,'VEC3',3,34962,{min,max}),NORMAL:add(n,'VEC3',3,34962),
        ...(uv.length?{TEXCOORD_0:add(new Uint16Array(uv),'VEC2',2,34962,{normalized:true})}:{}),
        ...(tint.length?{COLOR_0:add(new Uint8Array(tint),'VEC4',4,34962,{normalized:true})}:{}),
        JOINTS_0:add(new Uint8Array(joint),'VEC4',4,34962),
        WEIGHTS_0:compact?add(new Uint16Array(weights),'VEC4',4,34962,{normalized:true}):
          add(new Float32Array(weights),'VEC4',4,34962)},
        indices:add(idx,'SCALAR',1,34963),material});
    }
  }
  for(const [name,primitives] of [['lab_body',body],['armor_suit',armor]]) {
    if(!primitives.length)continue;
    const mesh=doc.meshes.push({name,primitives})-1;
    const layer=name==='armor_suit' && (recipe.edition>=5||!builtIn)?{extras:{gavaiLayer:'armor'}}:{};
    const node=doc.nodes.push({name,mesh,skin,...layer})-1;
    baseScene(doc).nodes.push(node);
  }
  doc.buffers[0].byteLength=bytes;
  const glb=pack(doc,bytes,chunks);
  return {glb,recipe,scale:rig.scale,legacy:rig.legacy,stats:{triangles,bytes:glb.length,
    rigged:true,bodyFitTested:false,bones:rig.joints.length}};
}
