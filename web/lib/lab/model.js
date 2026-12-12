import {appendPatterns} from './finish.js';
import { buildSuit } from './geometry.js';
import { encode } from './recipe.js';

export function surface({positions,indices}) {
  const p = new Float32Array(positions), n = new Float32Array(p.length);
  const min=[Infinity,Infinity,Infinity], max=min.map(v=>-v);
  for(let i=0;i<p.length;i++) {
    min[i%3]=Math.min(min[i%3],p[i]);
    max[i%3]=Math.max(max[i%3],p[i]);
  }
  if (p.length/3 >= 65535 || ![...min,...max].every(Number.isFinite)) throw Error('Invalid geometry');
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    const x=p[b]-p[a], y=p[b+1]-p[a+1], z=p[b+2]-p[a+2];
    const u=p[c]-p[a], v=p[c+1]-p[a+1], w=p[c+2]-p[a+2];
    const nx=y*w-z*v, ny=z*u-x*w, nz=x*v-y*u;
    if (nx*nx+ny*ny+nz*nz<1e-18) throw Error('Degenerate face');
    for(const j of [a,b,c]) { n[j]+=nx; n[j+1]+=ny; n[j+2]+=nz; }
  }
  for(let i=0;i<n.length;i+=3) {
    const l=Math.sqrt(n[i]**2+n[i+1]**2+n[i+2]**2);
    if (!l) throw Error('Invalid normal');
    n[i]/=l; n[i+1]/=l; n[i+2]/=l;
  }
  return { p,n,min,max,idx:new Uint16Array(indices) };
}

const align = n => (n+3)&~3;
export function linear(hex) {
  return hex.match(/../g).map(pair => {
    const c=parseInt(pair,16)/255;
    return Math.fround(c<.04045?c/12.92:((c+.055)/1.055)**2.4);
  });
}

// Keep silhouettes readable without an environment map. The emissive term
// is linear RGB, separate from reflections and restricted to generated parts.
const finishes={
  plate:{metal:.46,rough:.36,fill:.23},
  edge:{metal:.64,rough:.31,fill:.14},
  inset:{metal:.48,rough:.39,fill:.24},
  undersuit:{fill:.24},
  glass:{fill:.16},
};

export function suitMaterial(group,assisted,prefix='') {
  const rgb=linear(group.color);
  const finish=assisted && finishes[group.name];
  const polished=group.pattern==='lacquer'||group.pattern==='satin';
  const material={name:prefix+group.name,pbrMetallicRoughness:{
    baseColorFactor:[...rgb,1],metallicFactor:finish?.metal??group.metal,
    roughnessFactor:polished?group.rough:finish?.rough??group.rough}};
  if(group.name==='signal')material.emissiveFactor=group.lens?rgb.map(c=>+(c*.31).toFixed(6)):rgb;
  if(finish) {
    // Cap the contribution of white paint and leave the visor dark.
    const coated=group.pattern==='lacquer';
    const lift=coated ? .012 : group.name==='plate' ? .006 : 0;
    const gain=Math.min(coated ? .34 : finish.fill,(coated ? .108 : .115)/Math.max(.001,...rgb));
    material.emissiveFactor=rgb.map(v=>+(lift+gain*v).toFixed(6));
  }
  if(group.texture!==undefined) {
    const ref={index:group.texture};
    material.pbrMetallicRoughness.baseColorTexture=ref;
    if(finish && polished)material.emissiveTexture=ref;
    if(group.name==='signal') {
      material.emissiveTexture=ref;
      material.emissiveFactor=rgb.map(c=>+(c*.49).toFixed(6));
    }
  }
  return material;
}

// Generate a self-contained GLB. The viewer displays these exact bytes.
export function makeModel(options,{assisted=true}={}) {
  const {groups,recipe,shells,modules}=buildSuit(options);
  const chunks=[], views=[], accessors=[], materials=[], primitives=[];
  let bytes=0, triangles=0, vertices=0;
  const textures={};
  if(recipe.edition>=4)appendPatterns(textures,groups,data=>{
    const index=views.push({buffer:0,byteOffset:bytes,byteLength:data.byteLength})-1;
    chunks.push({at:bytes,data});
    bytes+=align(data.byteLength);
    return index;
  });
  function add(array, bounds, uv=false) {
    const index=array instanceof Uint16Array&&!uv, tint=array instanceof Uint8Array;
    const bufferView=views.length;
    views.push({buffer:0,byteOffset:bytes,byteLength:array.byteLength,target:index?34963:34962});
    chunks.push({at:bytes, data:new Uint8Array(array.buffer)});
    bytes+=align(array.byteLength);
    accessors.push({bufferView,componentType:index||uv?5123:tint?5121:5126,count:array.length/(index?1:uv?2:tint?4:3),
      type:index?'SCALAR':uv?'VEC2':tint?'VEC4':'VEC3',...bounds});
    return accessors.length-1;
  }
  groups.forEach((group,material)=>{
    const {p,n,min,max,idx}=surface(group);
    triangles+=idx.length/3;
    vertices+=p.length/3;
    materials.push(suitMaterial(group,assisted));
    const attributes={POSITION:add(p,{min,max}),NORMAL:add(n)};
    if(group.uv)attributes.TEXCOORD_0=add(group.uv,{normalized:true},true);
    if(group.tint)attributes.COLOR_0=add(new Uint8Array(group.tint),{normalized:true});
    primitives.push({attributes,indices:add(idx),material});
  });
  const doc={asset:{version:'2.0',generator:'GAVAI Suit Lab v'+recipe.edition},scene:0,scenes:[{nodes:[0]}],
    nodes:[{name:'armor_suit',mesh:0,extras:{recipe:encode(recipe)}}],meshes:[{primitives}],
    ...textures,materials,accessors,bufferViews:views,buffers:[{byteLength:bytes}]};
  const output=pack(doc,bytes,chunks);
  return {glb:output,recipe,stats:{triangles,vertices,modules,shells,bytes:output.length,
    primitives:primitives.length,rigged:false,bodyFitTested:false}};
}

export function pack(doc,bytes,chunks) {
  const json=new TextEncoder().encode(JSON.stringify(doc)), size=align(json.length);
  const output=new Uint8Array(28+size+bytes), view=new DataView(output.buffer);
  [0x46546c67,2,output.length,size,0x4e4f534a].forEach((v,i)=>view.setUint32(i*4,v,true));
  output.fill(32,20,20+size); output.set(json,20);
  view.setUint32(20+size,bytes,true); view.setUint32(24+size,0x004e4942,true);
  for(const {at,data} of chunks) output.set(data,28+size+at);
  return output;
}
