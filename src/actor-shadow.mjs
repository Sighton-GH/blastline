// Ground lighting is baked from the real sprite alpha once per existing LOD.
// One immutable draw replaces the former live ellipse; actor transforms and
// gameplay geometry never participate in this lookup.
const shadows = new WeakMap();

export function prepareActorShadow(image, createCanvas = () => document.createElement('canvas')) {
  if (!image || shadows.has(image)) return shadows.get(image) || null;
  const height = image.height, width = image.width;
  if (!(height > 0 && width > 0)) return null;
  const pad = Math.ceil(height * .07), castX = .34, castY = .105;
  const surface = createCanvas();
  surface.width = Math.ceil(width + height * castX + pad * 2);
  surface.height = Math.ceil(height * castY + pad * 2);
  const g = surface.getContext('2d');
  // Upper-left key light casts toward lower-right on the planar deck. The
  // height axis is flattened onto the road, with a restrained soft boundary.
  g.setTransform(1, 0, -castX, -castY, pad + height * castX, pad + height * castY);
  g.filter = `blur(${Math.max(.45, height * .007)}px)`;
  g.drawImage(image, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.filter = 'none';
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = 'rgba(7,20,26,.22)';
  g.fillRect(0, 0, surface.width, surface.height);
  g.globalCompositeOperation = 'source-over';
  const anchorX = pad + width / 2, anchorY = pad;
  g.translate(anchorX, anchorY + height * .009);
  g.scale(height * .19, height * .048);
  const contact = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  contact.addColorStop(0, 'rgba(5,16,21,.38)');
  contact.addColorStop(.45, 'rgba(5,16,21,.19)');
  contact.addColorStop(1, 'rgba(5,16,21,0)');
  g.fillStyle = contact;
  g.fillRect(-1, -1, 2, 2);
  const result = { surface, sourceHeight: height, width: surface.width, height: surface.height, anchorX, anchorY };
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
  context.drawImage(shadow.surface, (visibleLeft - left) / scale, 0, (visibleRight - visibleLeft) / scale, shadow.height,
    visibleLeft, top, visibleRight - visibleLeft, shadow.height * scale);
  return true;
}
