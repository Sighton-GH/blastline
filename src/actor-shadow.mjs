// Ground lighting is baked from the real sprite alpha once per existing LOD.
// One immutable draw replaces the former live ellipse; actor transforms and
// gameplay geometry never participate in this lookup.
const shadows = new WeakMap();
let strength = 1;
/** Sunlight throws harder shadows than dusk or moonlight. */
export function setShadowStrength(value) { strength = Math.max(0, Math.min(1, Number(value) || 0)); }

export function shadowAlphaBounds(data, width, height, padding = 2) {
  let left=width,top=height,right=-1,bottom=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]>0) {
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(right<left)return null;
  left=Math.max(0,left-padding);top=Math.max(0,top-padding);
  right=Math.min(width,right+padding+1);bottom=Math.min(height,bottom+padding+1);
  return{left,top,width:right-left,height:bottom-top};
}

// A shadow is soft, so it is baked small and drawn large. Four offset stamps
// finish the softening. A canvas blur filter would look the same on some
// phones and do nothing at all in Safari, where every shadow had a cut edge.
const SHADOW_ROWS = 84;
const TAPS = [[-.42, -.3], [.42, -.3], [-.42, .3], [.42, .3]];

export function prepareActorShadow(image, createCanvas = () => document.createElement('canvas')) {
  if (!image || shadows.has(image)) return shadows.get(image) || null;
  if (!(image.height > 0 && image.width > 0)) return null;
  const shrink = Math.min(1, SHADOW_ROWS / image.height);
  const height = image.height * shrink, width = image.width * shrink;
  const pad = Math.ceil(height * .07) + 1, castX = .34, castY = .105;
  const surface = createCanvas();
  surface.width = Math.ceil(width + height * castX + pad * 2);
  surface.height = Math.ceil(height * castY + pad * 2);
  const g = surface.getContext('2d');
  g.imageSmoothingQuality = 'high';
  // Upper-left key light casts toward lower-right on the planar deck. The
  // height axis is flattened onto the road, with a restrained soft boundary.
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = .25;
  for (const [dx, dy] of TAPS) {
    g.setTransform(1, 0, -castX, -castY, pad + height * castX + dx, pad + height * castY + dy);
    g.drawImage(image, 0, 0, width, height);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = 'rgba(7,20,26,.22)';
  g.fillRect(0, 0, surface.width, surface.height);
  g.globalCompositeOperation = 'source-over';
  const anchorX = pad + width / 2, anchorY = pad;
  // Dark contact exactly under whatever touches the road: the lowest slice of
  // the sprite itself, pressed flat. A single blot in the middle left anything
  // with its feet apart hovering.
  const sole = Math.max(2, Math.round(image.height * .045));
  const pressed = createCanvas();
  pressed.width = Math.max(1, Math.round(width)); pressed.height = 2;
  const p = pressed.getContext('2d');
  p.drawImage(image, 0, image.height - sole, image.width, sole, 0, 0, pressed.width, pressed.height);
  p.globalCompositeOperation = 'source-in'; p.fillStyle = 'rgb(5,16,21)'; p.fillRect(0, 0, pressed.width, pressed.height);
  for (const [reach, alpha] of [[.05, .5], [.026, .55]]) for (const [dx, dy] of TAPS) {
    g.globalAlpha = alpha * .3;
    g.drawImage(pressed, pad - width * .03 + dx * 1.6, anchorY - height * reach * .45 + dy * 1.6, width * 1.06, height * reach);
  }
  g.globalAlpha = 1;
  const bounds=shadowAlphaBounds(g.getImageData(0,0,surface.width,surface.height).data,surface.width,surface.height);
  let prepared=surface,offsetX=0,offsetY=0;
  if(bounds&&(bounds.width<surface.width||bounds.height<surface.height)) {
    prepared=createCanvas();prepared.width=bounds.width;prepared.height=bounds.height;
    prepared.getContext('2d').drawImage(surface,bounds.left,bounds.top,bounds.width,bounds.height,0,0,bounds.width,bounds.height);
    offsetX=bounds.left;offsetY=bounds.top;
    surface.width=surface.height=1;
  }
  pressed.width=pressed.height=1;
  const result = { surface:prepared, sourceHeight: height, width: prepared.width, height: prepared.height, anchorX:anchorX-offsetX, anchorY:anchorY-offsetY };
  shadows.set(image, result);
  return result;
}

export function actorShadow(image) { return shadows.get(image) || null; }

export function shareActorShadow(source, target) {
  const shadow = shadows.get(source);
  if (shadow && target) shadows.set(target, shadow);
}

export async function freezeActorShadow(source, target, surfaces) {
  const shadow = shadows.get(source);
  if (!shadow) return;
  shadow.surface = await surfaces.convert(shadow.surface);
  shadows.set(target, shadow);
}

// Shadows are fixed to the same ground point under bob/lean. Horizontal crop
// keeps the cast on the deck without clipping or moving the actor itself.
export function drawActorShadow(context, image, x, y, height, roadLeft = -Infinity, roadRight = Infinity) {
  const shadow = shadows.get(image);
  if (!shadow) return false;
  const scale = height / shadow.sourceHeight;
  const left = x - shadow.anchorX * scale, top = y - shadow.anchorY * scale;
  const visibleLeft = Math.max(left, roadLeft), visibleRight = Math.min(left + shadow.width * scale, roadRight);
  if (visibleRight <= visibleLeft) return true;
  const alpha = context.globalAlpha;
  if (strength < 1) context.globalAlpha = alpha * strength;
  if(visibleLeft===left&&visibleRight===left+shadow.width*scale) {
    context.drawImage(shadow.surface,left,top,shadow.width*scale,shadow.height*scale);
    if (strength < 1) context.globalAlpha = alpha;
    return true;
  }
  context.drawImage(shadow.surface, (visibleLeft - left) / scale, 0, (visibleRight - visibleLeft) / scale, shadow.height,
    visibleLeft, top, visibleRight - visibleLeft, shadow.height * scale);
  if (strength < 1) context.globalAlpha = alpha;
  return true;
}
