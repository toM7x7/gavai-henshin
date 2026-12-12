'use client';
import {useEffect,useMemo,useState,useRef,useCallback} from 'react';
import {initialDesign,clearSentence} from '../../lib/lab/start';
import SuitView from './SuitView';
import PartsBench from './PartsBench';
import {makeCandidates,mixSuit,slots} from '../../lib/lab/mix';
import {design,presets,styles,motifs,expressions,encode,decode,upgrade,createSuit,vary} from '../../lib/lab/recipe';
import {makeVrm,openAvatar} from '../../lib/lab/rig';
import {makeModel} from '../../lib/lab/model';

function download(bytes,name) {
  const url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}));
  const a=document.createElement('a');a.href=url;a.download=name;
  a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}

const vows={
  lamellar:'守りたいものがある。その想いを、胸に。',
  aero:'ためらいを振り切って、風より先へ。',
  carapace:'傷ついた日々も、重ねれば強さになる。',
};

// Short mechanical catches and a final two-note seal. No samples, remote
// services or persistent audio preference required, even in the single HTML.
function playSeal(ctx,{duration,expression,motif,sweep}){
  const output=ctx.createGain();
  output.connect(ctx.destination);
  const speed=duration/1000;
  const start=ctx.currentTime;
  const pitch=expression==='still'?220:expression==='blaze'?330:294;
  const interval=motif==='moon'?1.2:motif==='bolt'?2:1.5;
  function note(at,from,to,level,length,wave='sine'){
    const source=ctx.createOscillator(),gain=ctx.createGain();
    const t=start+at*speed;
    source.type=wave;
    source.frequency.setValueAtTime(from,t);
    source.frequency.exponentialRampToValueAtTime(to,t+length*.55);
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(level,t+.006);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length);
    source.connect(gain).connect(output);
    source.start(t);source.stop(t+length);
  }
  if(sweep){
    for(const beat of [.11,.34,.58,.80]){
      note(beat,160+beat*130,60,.09,.125);
      note(beat,990+beat*550,470,.038,.045,'triangle');
    }
  }
  note(sweep ? .94 : 0,pitch*.75,pitch,.085,.34);
  note(sweep?1:0,pitch*interval,pitch*interval,.052,.26);
  return ()=>output.disconnect();
}

export default function Editor({navigation,referenceImage,offline=false,enter,isMuted}) {
  const initial=useRef(null);
  if(!initial.current)initial.current=initialDesign();
  const entry=initial.current;
  const [recipe,setRecipe]=useState(entry.recipe);
  const [candidates,setCandidates]=useState(null);
  const [selection,setSelection]=useState({});
  const [previous,setPrevious]=useState(null);
  const [locks,setLocks]=useState({});
  const [source,setSource]=useState(entry.avatar?.doc?entry.avatar:null);
  const [text,setText]=useState(entry.sentence);
  const [notice,setNotice]=useState(entry.invalid?'設計コードを読み込めず、標準型を表示しています。':'');
  const [share,setShare]=useState('');
  const [reference,setReference]=useState(false);
  const [fit,setFit]=useState(entry.avatar?.fit??100);
  const [assisted,setAssisted]=useState(entry.avatar?.assisted??true);
  const [lighting,setLighting]=useState('studio');
  const [helmet,setHelmet]=useState(entry.avatar?.helmet??true);
  const [mode,setMode]=useState('rest');
  const [worn,setWorn]=useState(true);
  const [loading,setLoading]=useState(false);
  const [flash,setFlash]=useState(entry.sentence?1:0);
  const [vow,setVow]=useState(entry.sentence);
  const portraits=useRef(null);
  const audio=useRef(null);
  const [sound,setSound]=useState(false);
  useEffect(()=>()=>{audio.current?.close();audio.current=null;},[]);
  async function toggleSound(enabled){
    if(!enabled){
      audio.current?.close();audio.current=null;setSound(false);return;
    }
    if(isMuted?.()){setNotice('蒸着音を使うには、右下のSEをオンにしてください。');return;}
    let ctx;
    try{
      ctx=new AudioContext();
      audio.current=ctx;setSound(true);
      await ctx.resume();
    }catch{
      if(ctx && audio.current!==ctx)return;
      ctx?.close();audio.current=null;setSound(false);
      setNotice('この端末では蒸着音を再生できません。');
    }
  }
  const onIgnite=useCallback(cue=>{
    const ctx=audio.current;
    if(ctx?.state==='running' && !isMuted?.())return playSeal(ctx,cue);
  },[isMuted]);
  useEffect(()=>{
    function restore() {
      setCandidates(null);
      setPrevious(null);setLocks({});
      try { setRecipe(location.hash?decode(location.hash.slice(1)):design());setVow('');setText('');setNotice('');setShare(''); }
      catch {setNotice('設計コードを読み込めず、標準型を表示しています。');}
    }
    clearSentence();
    initial.current.avatar=null;
    window.addEventListener('hashchange',restore);
    return ()=>window.removeEventListener('hashchange',restore);
  },[]);
  const preview=useMemo(()=>candidates?mixSuit(candidates,selection):recipe,[candidates,selection,recipe]);
  const model=useMemo(()=>{
    const start=performance.now();
    const m=makeVrm(preview,source,{fit:fit/100,helmet,assisted});
    m.ms=performance.now()-start;
    return m;
  },[preview,source,fit,helmet,assisted]);
  const {recipe:r,stats}=model;
  function transform(){
    setWorn(true);setFlash(i=>i+1);
  }
  const choose=next=>{
    setRecipe(next);setNotice('');setShare('');
    history.replaceState(history.state,'','#'+encode(next));
  };
  function take(next,sentence){
    setPrevious({recipe:r,vow});
    setVow(sentence);choose(next);transform();
  }
  function openParts(){
    setSelection(Object.fromEntries(Object.keys(slots).map(k=>[k,0])));
    setCandidates(makeCandidates(r,locks));
    if(window.matchMedia('(max-width:800px)').matches)
      document.querySelector('.lab .bench')?.scrollIntoView({block:'start'});
  }
  function applyParts(next=preview){
    setPrevious({recipe,vow});
    choose(next);setCandidates(null);transform();
  }
  function recall(){
    setPrevious({recipe:r,vow});
    setVow(previous.vow);setText(previous.vow);
    choose(previous.recipe);transform();
  }
  const update=patch=>choose(design('',{...r,...patch}));
  const filename=r.style+(r.seed?'-'+r.seed:'')+(r.parts?'-'+encode(r).split('.')[10]:'');
  const save=()=>download(model.glb,'gavai-'+filename+'.vrm');
  const copy=async()=>{
    const url=offline?encode(r):location.origin+location.pathname+'#'+encode(r);
    try {await navigator.clipboard.writeText(url);setNotice('装甲の設計をコピーしました。素体・調整値・入力文は含みません。');}
    catch {setShare(url);}
  };
  async function importFile(event) {
    const file=event.target.files?.[0];event.target.value='';
    if(!file)return;
    setLoading(true);setNotice('');
    try {
      if(file.size>100*1024*1024)throw Error('100MB以下のVRMを選んでください。');
      const data=openAvatar(await file.arrayBuffer());
      const original=data.builtIn?null:data;
      const next=data.recipe||r;
      const margin=data.fit??(original?108:100);
      const head=data.helmet??!original;
      makeVrm(next,original,{fit:margin/100,helmet:head,assisted:data.assisted??assisted});
      if(data.assisted!==undefined)setAssisted(data.assisted);
      setSource(original);setFit(margin);setHelmet(head);
      choose(next);setWorn(false);setMode('rest');
      setPrevious(null);setLocks({});setText('');setVow('');
      setNotice('素体を読み込みました。「蒸着」で鎧を装着できます。');
    } catch(e) {setNotice(e.message.startsWith('100MB')?e.message:'このVRMは読み込めません。人型のVRM 0.x / 1.0を確認してください。');}
    finally{setLoading(false);}
  }
  function reset(){
    setSource(null);setFit(100);setHelmet(true);setWorn(true);setNotice('');
  }
  return <main className="lab">
    <header>{navigation}</header>
    <div className={candidates?"bench mixing":"bench"}>
      <section className="stage" data-light={lighting}>
        <div className="caption"><b>{r.parts?'胴・':'0'+(styles.indexOf(r.style)+1)+'　'}{presets[r.style].label}　/　{motifs[r.motif]??'原型'}</b>
          <span>{r.parts?'MIX':r.style.toUpperCase()}　/　VRM {model.legacy?'0.x':'1.0'}　{expressions[r.expression]}</span></div>
        <label className="lighting">照明
          <select value={lighting} onChange={e=>setLighting(e.target.value)}>
            <option value="studio">スタジオ</option>
            <option value="night">夜間</option>
            <option value="back">逆光</option>
            <option value="sun">晴天</option>
          </select>
        </label>
        <SuitView portraits={portraits} lighting={lighting} model={model} worn={candidates?true:worn} mode={candidates?'rest':mode} flash={flash} onIgnite={onIgnite}/>
        <div className="data"><span>{stats.bones} ボーン　{(stats.triangles/1000).toFixed(1)}k △</span>
          <span>VRM <b>{(stats.bytes/1000).toFixed(0)} KB</b></span>
          <span>組立 <b>{model.ms.toFixed(1)} ms</b></span></div>
      </section>
      <section className="controls">
        {candidates?<PartsBench portraits={portraits} candidates={candidates} selection={selection} locks={locks}
          setSelection={setSelection} onApply={applyParts} onCancel={()=>setCandidates(null)} helmet={helmet}/>:<>
        <div className="line">
          <h1>SUIT LAB</h1>
          <label className="seal"><input type="checkbox" checked={sound} onChange={e=>toggleSound(e.target.checked)}/> 蒸着音</label>
        </div>
        <form onSubmit={e=>{
          e.preventDefault();
          try {
            const input=text.trim();
            const coded=/^v\d+\./.test(input);
            take(coded?decode(input):vary(r,locks,input),coded?'':input);
            if(coded)setLocks({});
          } catch {setNotice('設計コードを確認してください。');}
        }}>
          <label htmlFor="idea">どんな自分に、変身したい？</label>
          <div className="line"><input id="idea" value={text} maxLength={400} autoComplete="off"
            onChange={e=>setText(e.target.value)} placeholder="例　怖くても、あの人を守りたい"/>
            <button disabled={!text.trim()||loading}>鎧を生む</button></div>
          <small>{vow?'「'+vow+'」　':''}{vows[r.style]}</small>
        </form>
        <button className="mixOpen" disabled={loading} onClick={openParts}>3案からパーツを選ぶ</button>
        <div className="types">{styles.map(s=><button key={s} aria-pressed={s===r.style}
          onClick={()=>{
            const colors=locks.colors?{color:r.color,light:r.light,trim:r.trim}:{};
            take(createSuit('',{style:s,...colors}),'');
            setLocks({colors:!!locks.colors});setText('');
          }}><i style={{background:'#'+presets[s].color}}/>{presets[s].label}</button>)}</div>
        <div className="crests" role="group" aria-label="額と肩の意匠">
          <span>意匠</span>
          {Object.entries(motifs).map(([id,name])=>
            <button key={id} aria-pressed={r.motif===id} onClick={()=>update({motif:id})}>{name}</button>)}
        </div>
        <div className="crests" role="group" aria-label="マスクの表情">
          <span>表情</span>
          {Object.entries(expressions).map(([id,name])=>
            <button key={id} aria-pressed={r.expression===id}
              onClick={()=>{update({expression:id,...(r.motif==='classic'?{motif:design('',{style:r.style}).motif}:{})});transform();}}>{name}</button>)}
        </div>
        {r.edition<4&&<div className="line">
          <small>旧版 v{r.edition} の造形を表示中</small>
          <button onClick={()=>{
            choose(upgrade(r));
            transform();
          }}>配色を引き継いで v4 を試す</button>
        </div>}
        <div className="personal">
          <div className="line">
            <small>{r.seed?'個体 '+r.seed.slice(-8).toUpperCase():'標準デザイン'}</small>
            {previous&&<button onClick={recall}>前案と比較</button>}
            <button onClick={()=>take(vary(r,locks),vow)}>{r.seed?'別案を作る':'自分用に仕立てる'}</button>
          </div>
          {r.seed&&<>
            <div className="pins" role="group" aria-label="別案に残す部分">
              <span>残す</span>
              {[['head','顔'],['shoulders','肩'],['colors','配色']].map(([key,label])=>
                <button key={key} aria-label={label+'を残す'} aria-pressed={!!locks[key]}
                  onClick={()=>setLocks({...locks,[key]:!locks[key]})}>{label}</button>)}
            </div>
            <small>残したい部分を選んで、別案や新しい言葉を試せます。型を選び直すと顔と肩をリセットします。</small>
          </>}
        </div>
        <div className="line">
          <label className="pick">{loading?'読込中…':'素体VRMを選ぶ'}<input type="file" accept=".vrm" disabled={loading} onChange={importFile}/></label>
          {source?<button onClick={reset}>標準に戻す</button>:<small>標準素体</small>}
        </div>
        {source&&<small>利用・改変できる素体を選んでください。端末内で処理。髪・服の突き抜けは試着で確認してください。保存時は元の利用条件が引き継がれます。</small>}
        <div className="types">
          <button className="wear" onClick={()=>worn?setWorn(false):transform()}>{worn?'装着解除':'蒸着'}</button>
          <button aria-pressed={mode==='move'} onClick={()=>setMode(mode==='move'?'rest':'move')}>{mode==='move'?'停止':'動作確認'}</button>
          <button aria-pressed={mode==='bind'} onClick={()=>setMode(mode==='bind'?'rest':'bind')}>Tポーズ</button>
        </div>
        <details className="tune" open={!!source}>
          <summary>形・色・ヘルメットを調整</summary>
          {[['bulk','装甲の厚み'],['flare','額・肩の張り'],
            ...(r.seed?[['crown','額の高さ'],['shoulder','肩の高さ']]:[]),['fit','装甲のゆとり']].map(([key,name])=>
            <label key={key}>{name}<output>{key==='fit'?fit+'%':r[key]}</output>
              <input type="range" min={key==='fit'?85:0} max={key==='fit'?135:100} value={key==='fit'?fit:r[key]}
                onChange={e=>key==='fit'?setFit(Number(e.target.value)):update({[key]:Number(e.target.value)})}/></label>)}
          <div className="colors">{[['color','装甲色'],['light','発光色'],...(r.seed?[['trim','縁の色']]:[])].map(([key,name])=>
            <label key={key}><input type="color" value={'#'+r[key]} onChange={e=>update({[key]:e.target.value.slice(1)})}/>{name}</label>)}</div>
          <label><input type="checkbox" checked={helmet} onChange={e=>setHelmet(e.target.checked)}/> ヘルメットを含める</label>
        </details>
        <label className="finish"><input type="checkbox" checked={assisted} onChange={e=>setAssisted(e.target.checked)}/>
          暗所で装甲色を保つ <small>VRM・GLBに反映</small></label>
        <button onClick={save} disabled={loading} className="download">鎧と素体をVRMで保存　↓</button>
        {enter&&<div className="types">
          <button disabled={loading} onClick={()=>enter('mirror',model)}>カメラAR（試験）</button>
          <button disabled={loading} onClick={()=>enter('ar',model)}>VRで装着</button>
        </div>}
        {notice&&<span role="status">{notice}</span>}
        {share&&<input readOnly value={share} onFocus={e=>e.target.select()} aria-label="設計リンク"/>}
        <div className="links"><button onClick={copy}>{offline?'設計コードをコピー':'設計リンクをコピー'}</button>
          <button onClick={()=>setReference(true)}>目標イメージ</button>
          <button onClick={()=>download(makeModel(r,{assisted}).glb,'suit-'+filename+'.glb')}>静止GLB</button></div>
        <small>VRMは装着状態・Tポーズで保存。GLBは標準の静止モデルです。{!enter&&'VR・ARでは保存したVRMを対応アプリで開けます。'}</small>
        </>}
      </section>
    </div>
    {reference&&<dialog ref={el=>{if(el&&!el.open)el.showModal();}} onClose={()=>setReference(false)}>
      <div className="line"><b>造形目標　/　AI生成の参考画</b><button onClick={()=>setReference(false)}>閉じる</button></div>
      {referenceImage}
    </dialog>}
  </main>;
}
