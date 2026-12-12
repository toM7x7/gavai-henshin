import {design,createSuit,encode,decode} from './recipe.js';

// Only the recipe goes into the URL. The sentence is handed off in this tab
// and discarded when the editor mounts, including under React Strict Mode.
const key=Symbol.for('gavai.lab.sentence');
export function startLab(router,text) {
  const sentence=text.trim().slice(0,400);
  const code=encode(createSuit(sentence));
  window[key]={code,sentence};
  router.push('/lab#'+code);
}

export function returnToLab(router,avatar) {
  const code=encode(avatar.recipe);
  window[key]={code,sentence:'',avatar};
  router.push('/lab#'+code);
}

export function initialDesign(){
  // A cached Next route can mount before the destination hash is committed.
  const pending=window[key];
  const code=pending?.code??location.hash.slice(1);
  try {
    return {recipe:code?decode(code):design(),
      sentence:pending?.sentence??'',
      avatar:pending?.avatar??null};
  } catch {
    return {recipe:design(),sentence:'',invalid:true};
  }
}

export function clearSentence(){delete window[key];}
