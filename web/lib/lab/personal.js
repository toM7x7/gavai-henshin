// Eight independent, symmetric cuts in bind space. Each part uses a single
// continuous transform across all of its finishes, including the eye gaskets.
// Keep pivots, the inner body, the sole and the weight layout untouched.
export function sculpt(groups,recipe) {
  const cuts=recipe.seed.match(/../g).map(s=>parseInt(s,16)/127.5-1);
  const [sweep,brow,span,slope,breast,cuff,hip,greave]=cuts;
  const crown=(recipe.crown-50)/50,shoulder=(recipe.shoulder-50)/50;
  const pivot=.240+.039*recipe.bulk/100;
  for(const {positions:p,ranges,name} of groups){
    if(name==='undersuit')continue;
    for(const {part,start,end,fixed} of ranges) {
      // The dome must still cover the head when the brow is low.
      if(fixed)continue;
      const piece=part.split('_')[0];
      for(let i=start*3;i<3*end;i+=3) {
        const x=p[i],a=Math.abs(x),side=Math.sign(x),y=p[i+1],z=p[i+2];
        switch(piece) {
          case 'helmet': {
            const rise=Math.max(0,y-1.64);
            p[i]+=x*brow*.083+side*sweep*rise*.22*Math.min(1,a/.085);
            const height=(recipe.parts?.head??recipe.style)==='carapace' ? .10 : crown<0 ? .16 : .32;
            p[i+1]+=rise*crown*height;
            // Low crests follow the dome forward at the temples.
            p[i+2]+=rise*(.095*sweep+Math.max(0,-crown)*.21);
            break;
          }
          case 'shoulder': {
            const lift=Math.max(0,y-1.31);
            p[i]+=side*((a-pivot)*span*.21+lift*slope*.16);
            p[i+1]+=lift*shoulder*.28+(a-pivot)*slope*.15;
            break;
          }
          case 'chest':
            p[i+2]+=Math.max(0,z-.075)*breast*.14;
            break;
          case 'forearm':
            p[i]+=side*(a-pivot-.13)*cuff*.16;
            p[i+2]+=Math.max(0,z-.05)*cuff*.19;
            break;
          case 'belt':
            p[i+1]+=Math.max(0,.95-y)*hip*.32;
            p[i]*=1+.16*hip*Math.max(0,1-a/.18)*Math.min(1,Math.max(0,z/.1));
            break;
          case 'shin':
            p[i]+=side*(a-.15)*greave*.12;
            p[i+2]+=Math.max(0,z-.03)*greave*.18;
            break;
        }
      }
    }
  }
}
