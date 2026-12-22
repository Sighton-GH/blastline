// Small glowing shapes, painted once and stamped many times. A combat frame
// only issues drawImage calls: no gradients or paths per shot or per kill.

export function paintStarburst(target, size, { points = 8, inner = .16, outer = .48, core = '#fffdf0', edge = '255,190,70', twist = 0 } = {}) {
  const middle = size / 2;
  const glow = target.createRadialGradient(middle, middle, 0, middle, middle, middle);
  glow.addColorStop(0, `rgba(${edge},.85)`);
  glow.addColorStop(.35, `rgba(${edge},.34)`);
  glow.addColorStop(1, `rgba(${edge},0)`);
  target.fillStyle = glow;
  target.fillRect(0, 0, size, size);
  const star = (scale, color) => {
    target.beginPath();
    for (let index = 0; index < points * 2; index += 1) {
      const angle = twist + index * Math.PI / points;
      // Alternate long and short spikes so the flash does not read as a flower.
      const reach = index % 2 ? inner : outer * (index % 4 ? .66 : 1);
      const x = middle + Math.sin(angle) * reach * size * scale, y = middle - Math.cos(angle) * reach * size * scale;
      index ? target.lineTo(x, y) : target.moveTo(x, y);
    }
    target.closePath();
    target.fillStyle = color;
    target.fill();
  };
  star(1, `rgba(${edge},.95)`);
  star(.68, core);
}

/** A tracer pointing up: soft light around a hot line, brightest at the head and thin at the tail. */
export function paintTracer(target, size, core, glow) {
  const middle = size / 2;
  target.lineCap = 'round';
  const fade = colour => { const run = target.createLinearGradient(0, 0, 0, size); run.addColorStop(0, colour); run.addColorStop(.55, colour); run.addColorStop(1, 'rgba(0,0,0,0)'); return run; };
  for (const [width, alpha, colour] of [[.72, .16, glow], [.5, .26, glow], [.32, .4, glow], [.17, 1, core]]) {
    target.globalAlpha = alpha; target.strokeStyle = fade(colour); target.lineWidth = size * width;
    target.beginPath(); target.moveTo(middle, size * .38); target.lineTo(middle, size * .82); target.stroke();
  }
  target.globalAlpha = 1;
}

export function paintGlow(target, size, color) {
  const middle = size / 2;
  const glow = target.createRadialGradient(middle, middle, 0, middle, middle, middle);
  glow.addColorStop(0, `rgba(${color},.8)`);
  glow.addColorStop(.4, `rgba(${color},.32)`);
  glow.addColorStop(1, `rgba(${color},0)`);
  target.fillStyle = glow;
  target.fillRect(0, 0, size, size);
}

export function paintShockRing(target, size, color = '255,214,120') {
  const middle = size / 2;
  const ring = target.createRadialGradient(middle, middle, size * .3, middle, middle, middle);
  ring.addColorStop(0, `rgba(${color},0)`);
  ring.addColorStop(.62, `rgba(${color},.9)`);
  ring.addColorStop(.74, `rgba(${color},.55)`);
  ring.addColorStop(1, `rgba(${color},0)`);
  target.fillStyle = ring;
  target.fillRect(0, 0, size, size);
}

export function createSpriteBank(makeCanvas) {
  const cache = new Map();
  return (name, size, paint) => {
    let sprite = cache.get(name);
    if (!sprite) {
      sprite = makeCanvas();
      sprite.width = sprite.height = size;
      paint(sprite.getContext('2d'), size);
      cache.set(name, sprite);
    }
    return sprite;
  };
}

// A kill flash swells fast, then lets go: size and opacity from its remaining life.
export function killPopPose(life, maxLife, result = {}) {
  const age = Math.max(0, Math.min(1, 1 - life / maxLife));
  result.scale = .55 + .6 * Math.sqrt(age);
  result.alpha = age < .25 ? 1 : 1 - (age - .25) / .75;
  result.ring = .4 + age * 1.15;
  return result;
}
