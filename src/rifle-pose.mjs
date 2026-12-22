// The soldier artwork carries its rifle low, pointing at the road beside the
// left elbow, so every shot seemed to leave an elbow sideways. This puts the
// rifle at the shoulder, aimed up the bridge, where the flash and the round
// really start. It is composed once per sprite while loading.

/** Per marching frame, in artwork pixels: size, shoulder column, and shoulder and muzzle rows. */
export const RIFLE_FRAMES = Object.freeze([
  Object.freeze({ width: 153, height: 272, x: 118, shoulder: 70, muzzle: 10 }),
  Object.freeze({ width: 155, height: 252, x: 123, shoulder: 66, muzzle: 8 }),
  Object.freeze({ width: 144, height: 271, x: 116, shoulder: 68, muzzle: 10 }),
  Object.freeze({ width: 154, height: 264, x: 120, shoulder: 68, muzzle: 8 }),
]);

/** Marks the old low barrel: dark, colourless pixels beyond the left sleeve. */
export function lowBarrelMask(data, width, height) {
  const mask = new Uint8Array(width * height);
  const right = Math.round(width * .19), top = Math.round(height * .28), bottom = Math.round(height * .52);
  for (let y = top; y < bottom; y += 1) for (let x = 0; x < right; x += 1) {
    const at = (y * width + x) * 4;
    if (data[at + 3] < 8) continue;
    const high = Math.max(data[at], data[at + 1], data[at + 2]), low = Math.min(data[at], data[at + 1], data[at + 2]);
    if (high < 92 && high - low < 34) mask[y * width + x] = 1;
  }
  return mask;
}

export function paintRifle(target, frame) {
  const { x, shoulder, muzzle } = frame;
  const bar = (left, top, width, height, body, light) => {
    target.fillStyle = body; target.fillRect(left, top, width, height);
    target.fillStyle = light; target.fillRect(left, top, Math.max(1, width * .3), height);
  };
  bar(x - 6, muzzle, 12, 9, '#1b2126', '#59646d');            // muzzle brake
  bar(x - 3.5, muzzle + 9, 7, 16, '#242b31', '#66727c');      // barrel
  bar(x - 7.5, muzzle + 24, 15, shoulder - muzzle - 20, '#2b333a', '#5b6771'); // handguard
  bar(x - 4.5, muzzle + 29, 9, 13, '#171c21', '#3f4a53');     // sight
}

/** Returns a new surface with the rifle at the shoulder. The body covers the stock. */
export function raiseRifle(image, frame, mask, createCanvas = () => document.createElement('canvas')) {
  const surface = createCanvas();
  surface.width = image.width; surface.height = image.height;
  const target = surface.getContext('2d');
  target.drawImage(image, 0, 0);
  if (mask) { target.globalCompositeOperation = 'destination-out'; target.drawImage(mask, 0, 0); }
  target.globalCompositeOperation = 'destination-over';
  target.save();
  target.scale(image.width / frame.width, image.height / frame.height);
  paintRifle(target, frame);
  target.restore();
  target.globalCompositeOperation = 'source-over';
  return surface;
}

/** Turns the mask into a surface that can be cut out of any recolour of the same frame. */
export function barrelCutout(image, createCanvas = () => document.createElement('canvas')) {
  const surface = createCanvas();
  surface.width = image.width; surface.height = image.height;
  const target = surface.getContext('2d', { willReadFrequently: true });
  target.drawImage(image, 0, 0);
  const pixels = target.getImageData(0, 0, image.width, image.height);
  const mask = lowBarrelMask(pixels.data, image.width, image.height);
  for (let at = 0; at < mask.length; at += 1) {
    pixels.data[at * 4] = pixels.data[at * 4 + 1] = pixels.data[at * 4 + 2] = 0;
    pixels.data[at * 4 + 3] = mask[at] ? 255 : 0;
  }
  target.putImageData(pixels, 0, 0);
  return surface;
}
