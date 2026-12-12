// A lab overlay is a top-level node. Its siblings belong to the wearer,
// even when a coat, bone or entire avatar is named "Armor".
const isLayer = (node) => node.userData?.gavaiLayer === 'armor';

function belongsToArmor(object, scopes) {
  let byName = false;
  for (let node = object; node; node = node.parent) {
    if (isLayer(node)) return true;
    if (!scopes.has(node)) scopes.set(node, node.children?.some(isLayer));
    if (scopes.get(node)) return false;
    if (/armor/i.test(node.name || '')) byName = true;
  }
  // Earlier VRMs and assembly.glb have only armor_suit / armor_* names.
  return byName;
}

export const isArmorObject = (object) => belongsToArmor(object, new Map());

function visitLayer(root, armor, visit) {
  // Only inspect each sibling list once per visibility change. Do not retain
  // whole scenes or stale classifications after a model is replaced.
  const scopes = new Map();
  root.traverse((o) => {
    if (o.isMesh && belongsToArmor(o, scopes) === armor) visit(o);
  });
}

export const armorMeshes = (root) => {
  const out = [];
  visitLayer(root, true, (m) => out.push(m));
  return out;
};

export const setArmorVisible = (root, visible) =>
  visitLayer(root, true, (m) => { m.visible = visible; });

export const setBodyVisible = (root, visible) =>
  visitLayer(root, false, (m) => { m.visible = visible; });
