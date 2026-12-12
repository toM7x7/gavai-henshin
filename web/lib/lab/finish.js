import {patterns} from './patterns.js';

// Build in rest space. Never regenerate the weave after fitting a different
// body, or the texture would slide across a bending arm.
const unit=n=>Math.round(Math.max(0,Math.min(1,n))*65535);
function mapSurface(group,pattern,project) {
  const xyz=group.positions;
  const uv=new Uint16Array(xyz.length/3*2);
  for(let i=0,k=0;i<xyz.length;i+=3){
    const [u,v]=project(xyz[i],xyz[i+1],xyz[i+2],i/3);
    uv[k++]=unit(u);uv[k++]=unit(v);
  }
  group.pattern=pattern;
  group.uv=uv;
}

export function prepareFinish(groups,recipe) {
  const [cloth,coat,edge,,signal]=groups;
  const face=recipe.parts?.head??recipe.style;
  const air=face==='aero', bug=face==='carapace';
  // A continuous warp along the arm and front. The slight bias in depth
  // keeps the weave visible when the model turns to profile.
  cloth.color='272e40';
  cloth.metal=.055;cloth.rough=.79;
  mapSurface(cloth,'weave',(x,y,z)=>[.5+.83*x+.33*z,.96-.53*y+.12*z]);
  signal.metal=.21;signal.rough=.155;
  mapSurface(signal,face,(x,y,z)=>{
    if(y>1.5) {
      if(air) {
        const rake={blaze:.38,still:.17,vow:.27}[recipe.expression];
        return [.5+4.1*x,.54-15*(y-1.601-rake*Math.abs(x))];
      }
      // Mirrored lenses with the same apparent facet pitch. A projected
      // field bends with the dome, rather than converging at its apex.
      return [.52+(Math.abs(x)-.052)*8.6-(z-.132)*1.15,.5-(y-(bug?1.613:1.607))*8.2];
    }
    if(recipe.style==='lamellar'&&Math.abs(x)<.06&&y>1.24&&y<1.37)
      return [.52+7*x,.5-7*(y-1.311)];
    return [.04,.04];
  });
  // Lift the crown of each panel and deepen its undercut. Retain some
  // diffuse color even in a room with no reflection probe.
  coat.metal=.55;coat.rough=.275;
  for(let i=0;i<coat.tint.length;i+=4) {
    const t=coat.tint[i];
    const c=Math.min(255,Math.max(42,Math.round(1.22*t-50)));
    coat.tint[i]=coat.tint[i+1]=coat.tint[i+2]=c;
  }
  edge.metal=.76;edge.rough=.225;
  // Offset the cutting direction on the two sides. A shared, very sparse
  // wear pattern leaves the silhouette and hero colors legible at a distance.
  mapSurface(coat,'lacquer',(x,y,z,index)=>{
    // Keep the same bevel contrast when a world removes its key light.
    const bevel=1-coat.tint[4*index]/255;
    return [.5+x*.8+z*.28,.12+.74*bevel+.13*Math.abs(x)+.075*Math.cos(y*22)];
  });
  mapSurface(edge,'satin',(x,y,z)=>[.5+x*.77-z*.4,.95-.5*y-.12*Math.abs(x)+.22*z]);
}

// Textures stay inside the GLB. Reuse one sampler and one image for both
// diffuse and emission, with no alpha, custom shaders or extra draw calls.
const pixels={};
export function appendPatterns(doc,groups,append) {
  const sampler=(doc.samplers??=[]).push({magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071})-1;
  for(const group of groups) {
    const name=group.pattern;
    if(!name)continue;
    const data=pixels[name]??=Uint8Array.from(atob(patterns[name]),c=>c.charCodeAt(0));
    const bufferView=append(data);
    const source=(doc.images??=[]).push({bufferView,mimeType:'image/png'})-1;
    group.texture=(doc.textures??=[]).push({sampler,source})-1;
  }
}
