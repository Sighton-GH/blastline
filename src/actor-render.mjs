// Reusable sprite masks keep hit/status lighting inside the actor's real alpha
// silhouette. They are baked during asset loading, not composited against the
// entire live game canvas for every actor in every frame.
import { shareActorShadow, freezeActorShadow } from './actor-shadow.mjs';
const masks = new WeakMap();
const enemyIdentities = new WeakMap();
const palettes = Object.freeze({ hit: '#ffc890', chill: '#9fe4ff', halt: '#ffe98f', charm: '#7dff8a' });

// Preserve the red infantry silhouette while giving the three otherwise
// identical specialist types readable equipment. Bake at each existing LOD;
// combat still draws one image, with no live tint/compositing pass.
export const GRUNT_IDENTITIES = Object.freeze(['sprinter', 'reflector', 'reflectorSpent', 'swarmer', 'gunner']);
export const ELITE_IDENTITIES = Object.freeze(['bulwark']);
export const SPECIAL_IDENTITIES = Object.freeze(['demolition']);

export function prepareEnemyIdentities(image, createCanvas = () => document.createElement('canvas'), types = GRUNT_IDENTITIES) {
  if (enemyIdentities.has(image)) return enemyIdentities.get(image);
  const result = Object.create(null);
  for (const type of types) {
    const canvas = createCanvas();
    canvas.width = image.width; canvas.height = image.height;
    const g = canvas.getContext('2d');
    g.drawImage(image, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.scale(image.width, image.height);
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (type === 'sprinter') {
      // Twin gold speed chevrons, also visible in monochrome by their shape.
      g.strokeStyle = '#ffd16b'; g.lineWidth = .035;
      for (const top of [.185, .245]) {
        g.beginPath(); g.moveTo(.39, top); g.lineTo(.50, top + .035); g.lineTo(.61, top); g.stroke();
      }
      g.fillStyle = '#ffca54';
      g.fillRect(.14, .20, .13, .035); g.fillRect(.72, .20, .13, .035);
    } else if (type === 'reflector' || type === 'reflectorSpent') {
      // A silver mirror plate and separated shoulder plates read as armor.
      const spent = type === 'reflectorSpent';
      g.fillStyle = spent ? '#65717a' : '#b9dce5';
      g.beginPath(); g.moveTo(.49, .15); g.lineTo(.63, .23); g.lineTo(.50, .33); g.lineTo(.37, .23); g.closePath(); g.fill();
      g.fillStyle = spent ? '#25323b' : '#46677c';
      g.beginPath(); g.moveTo(.49, .18); g.lineTo(.58, .23); g.lineTo(.50, .29); g.lineTo(.42, .23); g.closePath(); g.fill();
      g.fillStyle = spent ? '#86939c' : '#d7edf3';
      g.fillRect(.14, .19, .13, .045); g.fillRect(.72, .19, .13, .045);
      if (spent) {
        g.strokeStyle = '#111b23'; g.lineWidth = .018;
        g.beginPath(); g.moveTo(.49, .16); g.lineTo(.45, .215); g.lineTo(.54, .245); g.lineTo(.49, .32); g.stroke();
        g.beginPath(); g.moveTo(.45, .215); g.lineTo(.38, .235); g.moveTo(.54, .245); g.lineTo(.61, .22); g.stroke();
      }
    } else if (type === 'bulwark') {
      // Bare steel from the collar to the thighs: small rounds barely count.
      // The paint is taken off, the modelling stays, and it fades out into the
      // red of the legs and helmet, so it is still plainly one of theirs.
      const plate = colour => {
        const fade = g.createLinearGradient(0, .1, 0, .72);
        for (const [stop, alpha] of [[0, 0], [.1, 1], [.68, 1], [1, 0]]) fade.addColorStop(stop, colour.replace('A', alpha));
        return fade;
      };
      g.globalCompositeOperation = 'color'; g.fillStyle = plate('rgba(136,146,156,A)'); g.fillRect(0, .1, 1, .62);
      g.globalCompositeOperation = 'color-dodge'; g.globalAlpha = .3; g.fillStyle = plate('rgba(150,154,160,A)'); g.fillRect(0, .1, 1, .62);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      restoreOutline(g, image);
    } else if (type === 'gunner') {
      // A bandolier of brass across the chest, worn, not floating in front.
      g.strokeStyle = '#3a2a12'; g.lineWidth = .06;
      g.beginPath(); g.moveTo(.27, .19); g.lineTo(.68, .45); g.stroke();
      g.strokeStyle = '#ffc24a'; g.lineWidth = .036; g.lineCap = 'butt'; g.setLineDash([.03, .022]);
      g.beginPath(); g.moveTo(.27, .19); g.lineTo(.68, .45); g.stroke();
      g.setLineDash([]);
    } else if (type === 'demolition') {
      // A striped charge strapped to the chest plate.
      g.fillStyle = '#1b1a17'; g.fillRect(.33, .27, .34, .13);
      g.save(); g.beginPath(); g.rect(.345, .28, .31, .11); g.clip();
      g.strokeStyle = '#ffb52e'; g.lineWidth = .045; g.lineCap = 'butt';
      for (let x = .24; x < .8; x += .1) { g.beginPath(); g.moveTo(x, .42); g.lineTo(x + .12, .25); g.stroke(); }
      g.restore();
    } else {
      // Two violet capsules match the two child bodies released on a split.
      g.fillStyle = '#322942';
      g.fillRect(.34, .16, .32, .15);
      g.strokeStyle = '#d5b3ff'; g.lineWidth = .035;
      for (const x of [.43, .57]) {
        g.beginPath(); g.moveTo(x, .20); g.lineTo(x, .27); g.stroke();
      }
    }
    result[type] = canvas;
    shareActorShadow(image, canvas);
    // Gear is painted inside the body, so the outline masks are the same ones.
    masks.set(canvas, prepareActorMasks(image, createCanvas));
  }
  enemyIdentities.set(image, result);
  return result;
}

// Blend modes other than source-atop can paint outside the body: cut back to it.
function restoreOutline(g, image) {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(image, 0, 0);
  g.restore();
}

export function enemyIdentity(image, type, reflectedOnce = false) {
  const variant = type === 'reflector' && reflectedOnce ? 'reflectorSpent' : type;
  return enemyIdentities.get(image)?.[variant] || image;
}

export function prepareActorMasks(image, createCanvas = () => document.createElement('canvas')) {
  if (masks.has(image)) return masks.get(image);
  const result = Object.create(null);
  for (const [name, color] of Object.entries(palettes)) {
    const canvas = createCanvas();
    canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    context.globalCompositeOperation = 'source-in';
    context.fillStyle = color;
    context.fillRect(0, 0, canvas.width, canvas.height);
    result[name] = canvas;
  }
  masks.set(image, result);
  return result;
}

export function actorMask(image, name) {
  return masks.get(image)?.[name] || null;
}

// Keep every derivative lookup attached to the replacement image. The source
// canvases can then release their backing pixels after the caller swaps its LOD
// tables, while unsupported browsers continue using the original canvases.
export async function freezeActorSurfaces(image, surfaces) {
  const frozen = await surfaces.convert(image);
  await freezeActorShadow(image, frozen, surfaces);
  const existingMasks = masks.get(image);
  if (existingMasks) {
    const frozenMasks = Object.create(null);
    for (const [name, mask] of Object.entries(existingMasks)) frozenMasks[name] = await surfaces.convert(mask);
    masks.set(frozen, frozenMasks);
  }
  const identities = enemyIdentities.get(image);
  if (identities) {
    const frozenIdentities = Object.create(null);
    for (const [type, variant] of Object.entries(identities)) frozenIdentities[type] = await freezeActorSurfaces(variant, surfaces);
    enemyIdentities.set(frozen, frozenIdentities);
  }
  return frozen;
}

export function tintActor(image, color, alpha, createCanvas = () => document.createElement('canvas')) {
  const canvas = createCanvas();
  canvas.width = image.width; canvas.height = image.height;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  context.globalCompositeOperation = 'source-atop';
  context.globalAlpha = alpha;
  context.fillStyle = color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  shareActorShadow(image, canvas);
  return canvas;
}

// A newly spawned distant reinforcement must never cover a nearer survivor.
// The boss participates in the same ground-depth ordering as ordinary actors.
export function orderActors(enemies, boss, alpha, result = []) {
  result.length = 0;
  for (const enemy of enemies) result.push(enemy);
  if (boss) result.push(boss);
  const depth = actor => (actor.previousY ?? actor.y) * (1 - alpha) + actor.y * alpha;
  result.sort((a, b) => depth(a) - depth(b) || (a.id || 0) - (b.id || 0));
  return result;
}
