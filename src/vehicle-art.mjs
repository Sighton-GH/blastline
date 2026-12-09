import { enemyMuzzleAnchor } from './projectiles.mjs';

// Measured alpha>=8 bounds of the two 512x433 production WebPs. The complete
// image is drawn with uniform scale: no crop, yaw, or hull stretching. Tire
// bottoms retain the previous procedural vehicle's small ground allowance.
const ART = Object.freeze({
  technical: Object.freeze({ name: 'enemyTechnical', top: -.4, bottom: .048,
    alphaLeft: 26 / 512, alphaRight: 487 / 512, alphaTop: 11 / 433, alphaBottom: 423 / 433 }),
  transport: Object.freeze({ name: 'enemyTransport', top: -.5, bottom: .06,
    alphaLeft: 17 / 512, alphaRight: 496 / 512, alphaTop: 13 / 433, alphaBottom: 423 / 433 }),
});

export function vehicleArtDefinition(type) { return ART[type] || null; }

export function vehicleArtLayout(type, x, baseline, height, imageWidth, imageHeight, result = {}) {
  const art = ART[type];
  if (!art || !(height > 0) || !(imageWidth > 0) || !(imageHeight > 0)) return null;
  const scale = height * (art.bottom - art.top) / (imageHeight * (art.alphaBottom - art.alphaTop));
  result.width = imageWidth * scale; result.height = imageHeight * scale;
  result.x = x - result.width * (art.alphaLeft + art.alphaRight) / 2;
  result.y = baseline + height * art.top - result.height * art.alphaTop;
  result.left = result.x + result.width * art.alphaLeft;
  result.right = result.x + result.width * art.alphaRight;
  result.top = baseline + height * art.top;
  result.bottom = baseline + height * art.bottom;
  return result;
}

// The visible barrel and gameplay launch continue sharing the existing exact
// anchors. Only the roof cradle is new artwork; no projectile origin changes.
export function vehicleWeaponGeometry(type, x, baseline, height, charmed = false, result = {}) {
  if (!ART[type]) return null;
  const anchor = enemyMuzzleAnchor(type, 0, charmed);
  result.active = type === 'technical' || charmed;
  result.baseX = x;
  result.baseY = baseline - height * (type === 'transport' ? .44 : .352);
  result.tipX = x + height * anchor.x;
  result.tipY = baseline + height * anchor.y;
  result.width = Math.max(1.6, height * .032);
  return result;
}
