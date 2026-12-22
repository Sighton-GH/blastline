// Squad looks: colours to unlock. They change the picture and nothing else. No
// look comes near the enemy's red or the amber of warnings and sparks.
export const SQUAD_LOOKS = Object.freeze([
  Object.freeze({ id: 'blue', name: 'Bridge blue', swatch: '#1f56d8' }),
  Object.freeze({ id: 'jade', name: 'Jade', swatch: '#159a72', cost: 400, paint: Object.freeze({ hue: 160, saturation: .8, light: 1.02 }) }),
  Object.freeze({ id: 'violet', name: 'Violet', swatch: '#7b46d6', cost: 900, paint: Object.freeze({ hue: 264, saturation: .78, light: 1.08 }) }),
  Object.freeze({ id: 'arctic', name: 'Arctic', swatch: '#cfdde6', wave: 9, paint: Object.freeze({ hue: 205, saturation: .16, light: 1.9 }) }),
  Object.freeze({ id: 'night', name: 'Night watch', swatch: '#39465c', wave: 12, paint: Object.freeze({ hue: 218, saturation: .34, light: .94 }) }),
]);
export const LOOK_BY_ID = Object.freeze(Object.fromEntries(SQUAD_LOOKS.map(look => [look.id, look])));

/** Owned outright, or earned by a wave this device has really reached. */
export function hasLook(profile, id, bestWave = 0) {
  const look = LOOK_BY_ID[id];
  if (!look) return false;
  if (look.wave) return Math.max(bestWave, profile?.best?.wave || 0) >= look.wave;
  return !look.cost || Boolean(profile?.looks?.includes(id));
}

export const wornLook = (profile, bestWave = 0) => hasLook(profile, profile?.look, bestWave) ? profile.look : 'blue';

export function buyLook(profile, id) {
  const look = LOOK_BY_ID[id];
  if (!look?.cost || hasLook(profile, id)) return { profile, ok: false };
  if (!(profile.salvage >= look.cost)) return { profile, ok: false };
  return { ok: true, profile: { ...profile, salvage: profile.salvage - look.cost, looks: [...(profile.looks || []), id], look: id } };
}

/** Repaints the blue cloth in place. Skin, webbing, boots and rifle stay as they are. */
export function repaint(data, paint) {
  const segment = ((paint.hue % 360) + 360) % 360 / 60, index = Math.floor(segment), part = 1 - Math.abs(segment % 2 - 1);
  const wheel = [[1, part, 0], [part, 1, 0], [0, 1, part], [0, part, 1], [part, 0, 1], [1, 0, part]][index];
  for (let at = 0; at < data.length; at += 4) {
    if (data[at + 3] === 0) continue;
    const r = data[at], g = data[at + 1], b = data[at + 2], high = Math.max(r, g, b), low = Math.min(r, g, b);
    if (b !== high || high - low < 22) continue;
    // How blue it is decides how much is repainted, so edges stay smooth.
    const share = Math.min(1, (high - low - 22) / 46), chroma = (high - low) * paint.saturation;
    const middle = Math.min(238, (high + low) / 2 * paint.light), base = middle - chroma / 2;
    data[at] = r + (base + chroma * wheel[0] - r) * share;
    data[at + 1] = g + (base + chroma * wheel[1] - g) * share;
    data[at + 2] = b + (base + chroma * wheel[2] - b) * share;
  }
  return data;
}

export function paintLook(image, look, createCanvas = () => document.createElement('canvas')) {
  if (!look?.paint || !image) return image;
  const surface = createCanvas();
  surface.width = image.width; surface.height = image.height;
  const target = surface.getContext('2d', { willReadFrequently: true });
  target.drawImage(image, 0, 0);
  const pixels = target.getImageData(0, 0, surface.width, surface.height);
  repaint(pixels.data, look.paint);
  target.putImageData(pixels, 0, 0);
  return surface;
}
