import {createSuit,design,styles,upgrade} from './recipe.js';

export const slots={head:'顔',shoulders:'肩',torso:'胴',arms:'腕',legs:'脚'};
const lookup={
  helmet:'head',shoulder:'shoulders',chest:'torso',core:'torso',belt:'torso',back:'torso',
  arm:'arms',forearm:'arms',hand:'arms',thigh:'legs',knee:'legs',shin:'legs',boot:'legs',
};
export function slotForPart(part) {
  return lookup[part.split('_')[0]]??null;
}

export function family(r,slot) {
  if(slot==='arms'&&!r.parts)return {dawn:'lamellar',bolt:'aero',moon:'carapace'}[r.motif];
  return r.parts?.[slot]??r.style;
}

// A common palette and rig envelope let cut lines move without opening a
// seam. A is the current suit. B and C cover the other two families in
// each row, even if the wearer starts from a previously mixed design.
export function makeCandidates(input,locks={}) {
  const base=upgrade(input);
  const a=base.seed?base:createSuit('',{...base,seed:'8080808080808080',
    crown:50,shoulder:50,trim:base.style==='carapace'?'d9b777':'acbfd6'});
  return [a,...[1,2].map(offset=>{
    const cycle=key=>styles[(styles.indexOf(family(a,key))+offset)%3];
    const parts={head:cycle('head'),shoulders:cycle('shoulders'),arms:cycle('arms'),legs:cycle('legs')};
    const cut=createSuit('',{style:cycle('torso'),bulk:a.bulk,flare:a.flare,color:a.color,
      light:a.light,trim:a.trim,motif:a.motif,expression:a.expression});
    if(locks.head){
      parts.head=family(a,'head');cut.crown=a.crown;
      cut.seed=a.seed.slice(0,4)+cut.seed.slice(4);
    }
    if(locks.shoulders){
      parts.shoulders=family(a,'shoulders');cut.shoulder=a.shoulder;
      cut.seed=cut.seed.slice(0,4)+a.seed.slice(4,8)+cut.seed.slice(8);
    }
    return design('',{...cut,edition:6,parts});
  })];
}

// One byte pair for each of the head and shoulders, one byte each for
// chest, gauntlets, waist and greaves. The belt travels with the torso.
export function mixSuit(candidates,selection) {
  if(candidates.length!==3||!candidates.every(r=>r.seed))throw Error('candidates');
  const pick=key=>{
    const id=selection[key];
    if(!Number.isInteger(id)||id<0||id>2)throw Error('selection');
    return candidates[id];
  };
  const head=pick('head'),shoulders=pick('shoulders'),torso=pick('torso'),
    arms=pick('arms'),legs=pick('legs');
  if([head,shoulders,arms,legs].every(r=>r===torso))return torso;
  const seed=head.seed.slice(0,4)+shoulders.seed.slice(4,8)+torso.seed.slice(8,10)+
    arms.seed.slice(10,12)+torso.seed.slice(12,14)+legs.seed.slice(14);
  const parts={head:family(head,'head'),shoulders:family(shoulders,'shoulders'),
    arms:family(arms,'arms'),legs:family(legs,'legs')};
  return design('',{...torso,seed,edition:6,parts,crown:head.crown,shoulder:shoulders.shoulder});
}
