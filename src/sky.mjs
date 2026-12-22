// Painted sky, sea light and distance haze. The sky changes after every boss
// chapter, so a long run visibly travels from morning to night. Everything is
// painted once per chapter or resize into a cached surface: a combat frame only
// composites the finished image.

const TAU = Math.PI * 2;

export const SKY_CHAPTERS = Object.freeze([
  Object.freeze({
    id: 'morning', name: 'CLEAR MORNING', top: '#2f8fdb', middle: '#79c3ee', low: '#cfeaf3', haze: '#d6ebf1',
    sun: '#fff6d2', glow: '255,240,190', glowStrength: .8, cloudLight: '#ffffff', cloudShade: '#b9d3e6',
    ridge: '#8fb9d1', ridgeNear: '#74a4c2', tint: null, sea: '255,250,225', seaStrength: .34, stars: 0, lamps: 0, shadow: 1,
  }),
  Object.freeze({
    id: 'golden', name: 'GOLDEN HOUR', top: '#3d86c6', middle: '#9cc3d8', low: '#ffe1a6', haze: '#f8e2bd',
    sun: '#fff1b8', glow: '255,205,110', glowStrength: 1, cloudLight: '#fff4dc', cloudShade: '#d9ac8b',
    ridge: '#b9a99b', ridgeNear: '#98908f', tint: '#ffeeda', sea: '255,216,140', seaStrength: .46, stars: 0, lamps: 0, shadow: 1,
  }),
  Object.freeze({
    id: 'sunset', name: 'RED SUNSET', top: '#4a4f96', middle: '#d6789a', low: '#ffb877', haze: '#f6b896',
    sun: '#ffe2a0', glow: '255,140,80', glowStrength: 1, cloudLight: '#ffd0b0', cloudShade: '#8d5a86',
    ridge: '#8a628c', ridgeNear: '#6d4b77', tint: '#f6c9d2', sea: '255,160,110', seaStrength: .5, stars: .12, lamps: 0.4, shadow: 0.9,
  }),
  Object.freeze({
    id: 'dusk', name: 'VIOLET DUSK', top: '#1f2458', middle: '#54509a', low: '#c08bc0', haze: '#a792c4',
    sun: '#ffd9e8', glow: '226,150,220', glowStrength: .6, cloudLight: '#b79fd6', cloudShade: '#4a4684',
    ridge: '#5a5392', ridgeNear: '#443f78', tint: '#bcb4e4', sea: '214,170,240', seaStrength: .36, stars: .6, lamps: 1, shadow: 0.68,
  }),
  Object.freeze({
    id: 'night', name: 'MOONLIT NIGHT', top: '#080f2c', middle: '#17275a', low: '#41619a', haze: '#5877a8',
    sun: '#f4f8ff', glow: '170,200,255', glowStrength: .55, cloudLight: '#7f97c8', cloudShade: '#273a6d',
    ridge: '#2c4479', ridgeNear: '#203360', tint: '#8193c9', sea: '190,215,255', seaStrength: .42, stars: 1, lamps: 1, shadow: 0.6,
  }),
]);

export const WAVES_PER_SKY = 3;

export function skyChapterForWave(wave) {
  const safe = Number.isFinite(wave) ? Math.max(1, Math.floor(wave)) : 1;
  return Math.floor((safe - 1) / WAVES_PER_SKY) % SKY_CHAPTERS.length;
}

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = Math.imul(value ^ value >>> 15, 1 | value);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function sunPosition(width, height, seaRow) {
  // On the left, because the artwork is lit from there and every shadow falls to
  // the lower right. Between the left panel and the top bar, clear of the road's end.
  return width > height ? { x: width * .2, y: seaRow * .5, r: Math.max(11, seaRow * .13) }
    : { x: width * .21, y: seaRow * .56, r: Math.max(11, seaRow * .062) };
}

const channel = (hex, index) => Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
export function withAlpha(hex, alpha) {
  return `rgba(${channel(hex, 0)},${channel(hex, 1)},${channel(hex, 2)},${alpha})`;
}
function mixed(a, b, amount) {
  return `#${[0, 1, 2].map(index => Math.round(channel(a, index) + (channel(b, index) - channel(a, index)) * amount).toString(16).padStart(2, '0')).join('')}`;
}

function paintCloud(target, x, base, size, light, shade, random) {
  // A flat-bottomed cumulus: many small overlapping puffs under a domed
  // outline, tapering at both ends so no single ball is left hanging out.
  const parts = [];
  const humps = [random() * .5 - .45, random() * .5 - .05];
  for (let index = 0; index < 30; index += 1) {
    const along = (index + .2 + random() * .6) / 15 - 1;
    const dome = Math.max(0, 1 - along * along) * (.45 + .3 * Math.exp(-Math.pow((along - humps[0]) * 3.2, 2)) + .5 * Math.exp(-Math.pow((along - humps[1]) * 2.6, 2)));
    const radius = size * (.085 + .2 * Math.max(0, 1 - Math.abs(along)) * (.6 + random() * .5));
    parts.push({ x: x + along * size * 1.12, y: base - radius * .55 - random() * dome * size * .5, r: radius });
  }
  parts.sort((a, b) => a.y - b.y);
  const layer = (color, dx, dy, grow) => {
    const solid = withAlpha(color, 1), clear = withAlpha(color, 0);
    for (const part of parts) {
      const px = part.x + dx * part.r, py = part.y + dy * part.r, radius = part.r * grow;
      const fill = target.createRadialGradient(px, py, radius * .3, px, py, radius);
      fill.addColorStop(0, solid); fill.addColorStop(.55, solid); fill.addColorStop(1, clear);
      target.fillStyle = fill;
      target.beginPath(); target.arc(px, py, radius, 0, TAU); target.fill();
    }
  };
  target.save();
  target.beginPath(); target.rect(x - size * 1.6, base - size * 1.4, size * 3.2, size * 1.44); target.clip();
  layer(shade, 0, .28, 1.12);
  layer(mixed(shade, light, .6), .04, .1, 1);
  layer(light, .12, -.16, .8);
  target.restore();
}

function paintRidge(target, width, base, height, color, random, gapLeft, gapRight) {
  // Two headlands, one each side: the middle stays open for the bridge.
  for (const [from, to] of [[-.04, gapLeft], [gapRight, 1.04]]) {
    const steps = 22, phase = random() * TAU;
    target.beginPath(); target.moveTo(width * from, base);
    for (let index = 0; index <= steps; index += 1) {
      const along = index / steps;
      const outward = from < 0 ? 1 - along : along;
      const shape = Math.pow(outward, .72) * (.62 + .24 * Math.sin(phase + along * 7.3) + .14 * Math.sin(phase * 2 + along * 17));
      target.lineTo(width * (from + (to - from) * along), base - height * Math.max(0, shape));
    }
    target.lineTo(width * to, base); target.closePath();
    target.fillStyle = color; target.fill();
  }
}

/** Paint the opaque sky down to `seaRow`. The caller fades its lower edge. */
// Across the screen, size, height above the mist, and how far each melts into the air.
const MIDDLE_CLOUDS = [[.375, 1, 0, .46], [.6, .72, .05, .54]];

export function paintSky(target, width, height, seaRow, palette, seed = 7) {
  const random = seeded(seed + SKY_CHAPTERS.indexOf(palette) * 97);
  const sky = target.createLinearGradient(0, 0, 0, seaRow);
  sky.addColorStop(0, palette.top); sky.addColorStop(.52, palette.middle);
  sky.addColorStop(.88, palette.low); sky.addColorStop(1, palette.haze);
  target.fillStyle = sky;
  target.fillRect(0, 0, width, seaRow + 2);

  if (palette.stars > 0) {
    const count = Math.round(Math.min(150, width * seaRow / 1700) * palette.stars);
    for (let index = 0; index < count; index += 1) {
      const y = random() * seaRow * .78;
      target.fillStyle = `rgba(255,255,255,${(.4 + random() * .6) * (1 - y / seaRow)})`;
      const r = .5 + random() * random() * 1.3;
      target.beginPath(); target.arc(random() * width, y, r, 0, TAU); target.fill();
    }
  }

  const sun = sunPosition(width, height, seaRow);
  const reach = Math.max(width * .34, seaRow * 1.5);
  const glow = target.createRadialGradient(sun.x, sun.y, sun.r * .4, sun.x, sun.y, reach);
  glow.addColorStop(0, `rgba(${palette.glow},${.75 * palette.glowStrength})`);
  glow.addColorStop(.18, `rgba(${palette.glow},${.32 * palette.glowStrength})`);
  glow.addColorStop(1, `rgba(${palette.glow},0)`);
  target.fillStyle = glow; target.fillRect(0, 0, width, seaRow + 1);
  target.fillStyle = palette.sun;
  target.beginPath(); target.arc(sun.x, sun.y, sun.r, 0, TAU); target.fill();
  if (palette.id === 'night') {
    target.fillStyle = 'rgba(176,196,232,.55)';
    for (const [dx, dy, r] of [[-.3, -.2, .22], [.25, .18, .28], [-.05, .42, .14]]) {
      target.beginPath(); target.arc(sun.x + dx * sun.r, sun.y + dy * sun.r, r * sun.r, 0, TAU); target.fill();
    }
  }

  const wide = width > height;
  const cloudCount = wide ? 8 : 7, placed = [];
  for (let index = 0; index < cloudCount; index += 1) {
    const depth = index / (cloudCount - 1);
    const lane = wide ? (index * .381 + .07 + random() * .06) % 1 : (index * .43 + .12 + random() * .1) % 1;
    const size = (wide ? width * .052 : width * .15) * (.5 + depth * .75) * (.85 + random() * .3);
    // Farther clouds sit lower, smaller and closer to the colour of the air.
    const air = .5 - depth * .42;
    const y = seaRow * (.84 - depth * .52 - random() * .06);
    let x = lane * 1.1 - .05;
    // Low clouds keep clear of the middle, where the bridge thins into the mist.
    if (y > seaRow * .5 && Math.abs(x - .5) < .24) x += x < .5 ? -.26 : .26;
    if (Math.abs(x * width - sun.x) < size * 1.15 + sun.r && Math.abs(y - size * .3 - sun.y) < size * .5 + sun.r) x -= (size * 1.6 + sun.r) / width;
    placed.push([width * x, y, size]);
    paintCloud(target, width * x, y, size,
      mixed(palette.cloudLight, palette.low, air), mixed(palette.cloudShade, palette.middle, air), random);
  }

  if (wide) {
    // A wide screen shows only a strip of sky between the top bar and the mist.
    // These small, faint clouds fill its middle, either side of the bridge's end.
    const drift = seeded(seed * 31 + SKY_CHAPTERS.indexOf(palette));
    for (const [lane, scale, lift, air] of MIDDLE_CLOUDS) {
      const size = Math.min(width * .034, seaRow * .3) * scale;
      const base = Math.max(seaRow * (.63 - lift), 64 + size * .6);
      // Step aside from a big cloud that already hangs here, so two never merge into a lump.
      const start = lane + (drift() - .5) * .03;
      const x = width * (start + ([0, -.035, .035, -.07, .07].find(step => placed.every(([px, py, other]) =>
        Math.abs(width * (start + step) - px) > (size + other) * 1.15 || Math.abs(base - py) > (size + other) * .8)) ?? 0));
      placed.push([x, base, size]);
      paintCloud(target, x, base, size,
        mixed(palette.cloudLight, palette.low, air), mixed(palette.cloudShade, palette.middle, air + .12), drift);
    }
  }

  const relief = Math.min(height * .05, seaRow * .3);
  paintRidge(target, width, seaRow + 2, relief, palette.ridge, random, .4, .6);
  paintRidge(target, width, seaRow + 2, relief * .56, palette.ridgeNear, random, .3, .72);
  // Sea mist swallows the feet of the headlands.
  const mist = target.createLinearGradient(0, seaRow - relief * 1.1, 0, seaRow);
  mist.addColorStop(0, withAlpha(palette.haze, 0)); mist.addColorStop(.9, palette.haze); mist.addColorStop(1, palette.haze);
  target.fillStyle = mist; target.fillRect(0, seaRow - relief * 1.1, width, relief * 1.1 + 2);
}

/** The sky carried on below the skyline as sea mist, with soft uneven billows. */
export function paintMistySky(target, width, height, seaRow, endRow, palette) {
  paintSky(target, width, height, seaRow, palette);
  if (endRow > seaRow) { target.fillStyle = palette.haze; target.fillRect(0, seaRow, width, endRow - seaRow + 1); }
  const random = seeded(53), depth = Math.max(18, Math.min(height * .07, seaRow * .5));
  for (let index = 0; index < 16; index += 1) {
    const x = width * ((index + random()) / 16), y = seaRow - depth * (.1 + random() * .35);
    const reach = Math.max(width * .09, depth * 2) * (.7 + random() * .8);
    target.save();
    target.translate(x, y); target.scale(1, depth * (.55 + random() * .4) / reach);
    const billow = target.createRadialGradient(0, 0, 0, 0, 0, reach);
    billow.addColorStop(0, withAlpha(palette.haze, .62)); billow.addColorStop(.5, withAlpha(palette.haze, .3)); billow.addColorStop(1, withAlpha(palette.haze, 0));
    target.fillStyle = billow;
    target.beginPath(); target.arc(0, 0, reach, 0, TAU); target.fill();
    target.restore();
  }
}

/** Keep a painted strip solid at the top and dissolve it, without a visible edge, to nothing. */
export function fadeDown(target, width, top, bottom) {
  const fade = target.createLinearGradient(0, top, 0, bottom);
  for (let index = 0; index <= 12; index += 1) {
    const t = index / 12;
    fade.addColorStop(t, `rgba(0,0,0,${+(1 - t * t * (3 - 2 * t)).toFixed(4)})`);
  }
  target.save();
  target.globalCompositeOperation = 'destination-in';
  target.fillStyle = fade;
  target.fillRect(0, top, width, bottom - top + 1);
  target.restore();
}

/** Light path under the sun or moon, painted on the water before the bridge. */
export function paintSeaLight(target, width, height, seaRow, palette) {
  const sun = sunPosition(width, height, seaRow);
  const spread = width * (width > height ? .085 : .12);
  target.save();
  target.globalCompositeOperation = 'lighter';
  const light = target.createLinearGradient(0, seaRow, 0, height);
  light.addColorStop(0, `rgba(${palette.sea},${palette.seaStrength})`);
  light.addColorStop(.45, `rgba(${palette.sea},${palette.seaStrength * .42})`);
  light.addColorStop(1, `rgba(${palette.sea},0)`);
  target.fillStyle = light;
  const random = seeded(311);
  const rows = 92;
  for (let index = 0; index < rows; index += 1) {
    const along = (index + random() * .5) / rows;
    const y = seaRow + (height - seaRow) * along * along;
    const half = spread * (.28 + along * 1.05) * (.35 + random() * .65);
    // Broken glints that thin to nothing at both ends, not solid bars.
    const x = sun.x + (random() - .5) * spread * (.5 + along), thick = 1 + along * 3.8, bend = (random() - .5) * thick;
    target.beginPath();
    target.moveTo(x - half, y);
    target.quadraticCurveTo(x - half * .25, y - thick + bend, x + half, y);
    target.quadraticCurveTo(x + half * .2, y + thick + bend, x - half, y);
    target.fill();
  }
  target.restore();
}

/** Multiply the finished deck and sea by the chapter's light. */
export function paintAmbientLight(target, width, height, palette) {
  if (!palette.tint) return;
  target.save();
  target.globalCompositeOperation = 'multiply';
  target.fillStyle = palette.tint;
  target.fillRect(0, 0, width, height);
  target.restore();
}
