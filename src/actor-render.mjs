// Reusable sprite masks keep hit/status lighting inside the actor's real alpha
// silhouette. They are baked during asset loading, not composited against the
// entire live game canvas for every actor in every frame.
import { shareActorShadow, freezeActorShadow } from './actor-shadow.mjs';
const masks = new WeakMap();
const enemyIdentities = new WeakMap();
const palettes = Object.freeze({ hit: '#ffffff', chill: '#9fe4ff', halt: '#ffe98f', charm: '#7dff8a' });

// Preserve the red infantry silhouette while giving the three otherwise
// identical specialist types readable equipment. Bake at each existing LOD;
// combat still draws one image, with no live tint/compositing pass.
export function prepareEnemyIdentities(image, createCanvas = () => document.createElement('canvas')) {
  if (enemyIdentities.has(image)) return enemyIdentities.get(image);
  const result = Object.create(null);
  for (const type of ['sprinter', 'reflector', 'reflectorSpent', 'swarmer']) {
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
    prepareActorMasks(canvas, createCanvas);
  }
  enemyIdentities.set(image, result);
  return result;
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
export function orderActors(enemies, boss, alpha, result = [], presentations = null) {
  result.length = 0;
  for (const enemy of enemies) result.push(enemy);
  if (boss) result.push(boss);
  if (presentations) for (const presentation of presentations) result.push(presentation);
  const depth = actor => (actor.previousY ?? actor.y) * (1 - alpha) + actor.y * alpha;
  result.sort((a, b) => depth(a) - depth(b) || (a.id || 0) - (b.id || 0));
  return result;
}
