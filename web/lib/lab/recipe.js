// Only these values travel in a shared URL. Free text stays with the author.
export const presets = {
  lamellar: { label: '守護', color: '254f99', light: '16dfff', bulk: 60, flare: 58 },
  aero: { label: '疾風', color: 'd5deed', light: 'ff3329', bulk: 22, flare: 85 },
  carapace: { label: '甲虫', color: '127057', light: 'ffaa22', bulk: 83, flare: 46 },
};
export const motifs = {dawn:'暁',bolt:'雷光',moon:'月蝕'};
export const expressions={still:'静寂',vow:'決意',blaze:'激情'};
export const activation={
  still:{duration:1150,peak:.7},vow:{duration:880,peak:1.4},
  blaze:{duration:670,peak:2.35},legacy:{duration:880,peak:0},
};
export const styles = Object.keys(presets);
// The order of these four digits is part of the v6 wire format.
const partKeys=['head','shoulders','arms','legs'];
const hex = /^[0-9a-f]{6}$/i;

// Only explicit creation uses randomness. Decode, editing, export and
// rendering never mint a new identity, and the seed contains no user text.
const seedPattern=/^[0-9a-f]{16}$/;
const palette=['b8d5ed','d6b573','f3a589','89d7cc','a399d9','d1d9e4','7c97b9','edd5a2'];
function newSeed(){
  return Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>b.toString(16).padStart(2,'0')).join('');
}
export function createSuit(text='',options={}) {
  const seed=options.seed??newSeed();
  if(typeof seed!=='string'||!seedPattern.test(seed))throw Error('seed');
  const value=i=>parseInt(seed.slice(i,i+2),16);
  const params={seed,trim:options.trim??palette[value(10)%palette.length],
    crown:options.crown??Math.round(100*value(0)/255),
    shoulder:options.shoulder??Math.round(100*value(4)/255)};
  return design(text,{...options,...params,edition:5});
}

// Hold on to chosen details across both a new sentence and a new take.
// The last four cuts still vary when all three locks are set.
export function vary(source,locks={},text) {
  const r=upgrade(source);
  const next=text===undefined ? createSuit('',{style:r.style,motif:r.motif,expression:r.expression,
    color:r.color,light:r.light,bulk:r.bulk,flare:r.flare}) : createSuit(text);
  if(r.edition<5)return next;
  if(locks.colors)Object.assign(next,{color:r.color,light:r.light,trim:r.trim});
  if(locks.head || locks.shoulders)Object.assign(next,{style:r.style,motif:r.motif,flare:r.flare});
  if(locks.head)Object.assign(next,{expression:r.expression,crown:r.crown});
  if(locks.shoulders)Object.assign(next,{bulk:r.bulk,shoulder:r.shoulder});
  next.seed=(locks.head?r:next).seed.slice(0,4)+(locks.shoulders?r:next).seed.slice(4,8)+next.seed.slice(8);
  if(r.parts && (text===undefined||locks.head||locks.shoulders)){
    const parts=text===undefined?r.parts:{
      head:locks.head?r.parts.head:next.style,shoulders:locks.shoulders?r.parts.shoulders:next.style,
      arms:{moon:'carapace',dawn:'lamellar',bolt:'aero'}[next.motif],legs:next.style};
    return design('',{...next,edition:6,parts});
  }
  return next;
}

export function design(text = '', options = {}) {
  const input = text.slice(0,400).normalize('NFKC');
  const style = options.style ?? (/甲虫|甲殻|昆虫|殻|傷|立ち直|折れない|何度でも|再生|不屈|蘇|よみがえ|立ち上が|scarab|beetle/i.test(input) ? 'carapace' :
    /飛行|流線|風|俊敏|高速|飛び|自由|越え|駆け|羽ばた|翼|疾走|aero|swift|gale/i.test(input) ? 'aero' : 'lamellar');
  if (!styles.includes(style)) throw new Error('style');
  const preset = presets[style];
  // v1 links retain their original cut. New suits combine a silhouette and a crest.
  const motif=options.motif??(/雷|稲妻|電光|閃光|疾走|thunder|lightning/i.test(input)?'bolt':
    /月|夜空|星|静寂|影|闇|moon|shadow/i.test(input)?'moon':
    /太陽|暁|朝日|光|夜明け|希望|sun|dawn/i.test(input)?'dawn':
    {lamellar:'dawn',aero:'bolt',carapace:'moon'}[style]);
  if(typeof motif!=='string'||motif!=='classic' && !Object.hasOwn(motifs,motif))throw Error('motif');
  const expression=options.expression??(motif==='classic'?'legacy':
    /激情|怒り|叫|炎|燃え|灼熱|衝動|猛|rage|blaze/i.test(input)?'blaze':
    /静|穏やか|優し|祈|安ら|凪|癒|calm|gentle/i.test(input)?'still':'vow');
  if(typeof expression!=='string'||(expression!=='legacy'&&!Object.hasOwn(expressions,expression)))throw Error('expression');
  if(motif==='classic' && expression!=='legacy')throw Error('classic');
  // Earlier codes freeze the complete mesh and packing, including the materials.
  if(options.edition!==undefined && ![1,2,3,4,5,6].includes(options.edition))throw Error('edition');
  const edition=motif==='classic'?1:expression==='legacy'?2:options.edition===3?3:options.edition>=5?options.edition:4;
  let color = preset.color;
  for (const [match, value] of [[/紺|青|蒼|blue/i,'254f99'], [/黒|漆黒|black/i,'242b38'],
    [/白|銀|white|silver/i,'d5deed'], [/緑|翠|green/i,'127057'], [/紫|violet/i,'653f9e'],
    [/赤|紅|red/i,'b62339'], [/金色|gold/i,'cea153']]) {
    if (match.test(input)) { color = value; break; }
  }
  const light=/夜明け|希望|朝日|暁|太陽/.test(input)?'ffba54':/炎|燃え|怒り/.test(input)?'ff4926':
    /優し|大切|愛/.test(input)?'ffa4c9':/雷|稲妻|電光/.test(input)?'85cfff':/月|星|夜空/.test(input)?'b89bff':preset.light;
  const recipe = {
    edition, style, motif, expression, color: options.color ?? color, light: options.light ?? light,
    bulk: options.bulk ?? (/重装|巨大|守り|守る|勇気|heavy/i.test(input) ? 95 : /軽量|細身|slim/i.test(input) ? 10 : preset.bulk),
    flare: options.flare ?? (/鋭|翼|角|越え|突破|sharp/i.test(input) ? 96 : preset.flare),
  };
  if(options.edition>=5) {
    if(edition<5||typeof options.seed!=='string'||!seedPattern.test(options.seed))throw Error('seed');
    const {seed,trim,crown,shoulder}=options;
    if(typeof trim!=='string'||!hex.test(trim))throw Error('trim');
    for(const n of [crown,shoulder])if(!Number.isInteger(n)||n<0||n>100)throw Error('cut');
    Object.assign(recipe,{seed,trim:trim.toLowerCase(),crown,shoulder});
    if(edition===6){
      if(!partKeys.every(key=>styles.includes(options.parts?.[key])))throw Error('parts');
      recipe.parts=Object.fromEntries(partKeys.map(key=>[key,options.parts[key]]));
    }
  }
  for (const key of ['color','light']) {
    if (typeof recipe[key] !== 'string' || !hex.test(recipe[key])) throw new Error(key);
    recipe[key] = recipe[key].toLowerCase();
  }
  for (const key of ['bulk','flare']) {
    const n = recipe[key];
    if (!Number.isInteger(n) || n < 0 || n > 100) throw new Error(key);
  }
  return recipe;
}
export function upgrade(recipe) {
  if(recipe.edition>=4)return recipe;
  const defaults=design('',{style:recipe.style});
  return design('',{...recipe,edition:4,
    motif:recipe.motif==='classic'?defaults.motif:recipe.motif,
    expression:recipe.expression==='legacy'?'vow':recipe.expression});
}

export function encode(r) {
  const parts=[r.style,r.color,r.light,r.bulk,r.flare];
  if(r.edition===6){
    const cuts=partKeys.map(k=>styles.indexOf(r.parts[k])).join('');
    return ['v6',...parts,r.seed,r.trim,r.crown,r.shoulder,cuts,r.motif,r.expression].join('.');
  }
  if(r.edition===5)return ['v5',...parts,r.seed,r.trim,r.crown,r.shoulder,r.motif,r.expression].join('.');
  if(r.expression && r.expression!=='legacy')return [r.edition===3?'v3':'v4',...parts,r.motif,r.expression].join('.');
  return (r.motif && r.motif!=='classic'?['v2',...parts,r.motif]:['v1',...parts]).join('.');
}
export function decode(code) {
  if (typeof code !== 'string' || code.length > 88) throw new Error('recipe');
  const [version,style,color,light,bulk,flare,...rest] = code.split('.');
  const [seed,trim,crown,shoulder]=rest;
  const [motif,expression]=version==='v6'?rest.slice(5):version==='v5'?rest.slice(4):rest;
  const detail=version==='v5'||version==='v6'?{seed,trim,crown:Number(crown),shoulder:Number(shoulder)}:{};
  if(version==='v6'){
    if(!/^[0-2]{4}$/.test(rest[4]))throw Error('parts');
    detail.parts=Object.fromEntries(partKeys.map((key,i)=>[key,styles[Number(rest[4][i])]]));
  }
  const edition=Number(version.slice(1));
  const recipe=design('',{...detail,edition,style,color,light,expression:edition>=3?expression:'legacy',
    motif:edition===1?'classic':motif,bulk:Number(bulk),flare:Number(flare)});
  if (encode(recipe) !== code) throw new Error('recipe');
  return recipe;
}
