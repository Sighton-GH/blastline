const FONT_SIZE = 64;
const STROKE_RATIO = .14;
const STROKE_COLOR = 'rgba(0,0,0,.48)';

// Floating labels repeat while their projected size changes every frame. Bake
// each text/color once at a generous resolution, then scale its two layers.
// Keeping stroke and fill separate preserves the original fade compositing.
export function createCombatTextCache({ maxEntries = 96, maxPixels = 1024 * 1024, createCanvas = () => document.createElement('canvas') } = {}) {
  const entries = new Map();
  let measureContext;
  let pixels = 0;
  let hits = 0;
  let misses = 0;
  let evictions = 0;
  let uncached = 0;

  function drawNative(target, text, color, size, x, y) {
    target.font = `1000 ${size}px system-ui`;
    target.textAlign = 'center';
    target.textBaseline = 'alphabetic';
    target.lineJoin = 'round';
    target.lineCap = 'round';
    target.lineWidth = Math.max(.6, size * STROKE_RATIO);
    target.strokeStyle = STROKE_COLOR;
    target.fillStyle = color;
    target.strokeText(text, x, y);
    target.fillText(text, x, y);
  }

  function texture(text, color) {
    const key = `${color}\0${text}`;
    const cached = entries.get(key);
    if (cached) {
      entries.delete(key);
      entries.set(key, cached);
      hits += 1;
      return cached;
    }
    misses += 1;
    if (!measureContext) {
      const measureCanvas = createCanvas();
      measureCanvas.width = measureCanvas.height = 1;
      measureContext = measureCanvas.getContext('2d');
      measureContext.font = `1000 ${FONT_SIZE}px system-ui`;
      measureContext.textAlign = 'center';
      measureContext.textBaseline = 'alphabetic';
    }
    const metrics = measureContext.measureText(text);
    const padding = Math.ceil(FONT_SIZE * STROKE_RATIO + 4);
    const left = Math.ceil(Math.max(0, metrics.actualBoundingBoxLeft ?? metrics.width / 2)) + padding;
    const right = Math.ceil(Math.max(0, metrics.actualBoundingBoxRight ?? metrics.width / 2)) + padding;
    const top = Math.ceil(Math.max(0, metrics.actualBoundingBoxAscent ?? FONT_SIZE)) + padding;
    const bottom = Math.ceil(Math.max(0, metrics.actualBoundingBoxDescent ?? FONT_SIZE * .25)) + padding;
    const width = left + right;
    const height = top + bottom;
    const cost = width * 2 * height;
    // Never truncate a message or allocate an oversized cache entry.
    if (cost > maxPixels || maxEntries < 1) { uncached += 1; return null; }
    while (entries.size >= maxEntries || pixels + cost > maxPixels) {
      const oldestKey = entries.keys().next().value;
      const oldest = entries.get(oldestKey);
      entries.delete(oldestKey);
      pixels -= oldest.pixels;
      oldest.canvas.width = oldest.canvas.height = 1;
      evictions += 1;
    }
    const canvas = createCanvas();
    canvas.width = width * 2;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.font = `1000 ${FONT_SIZE}px system-ui`;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    // Miter joins make acute glyph corners (notably W) grow long black spikes.
    // Round joins keep the outline close to the actual letters at every scale.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.lineWidth = FONT_SIZE * STROKE_RATIO;
    context.strokeStyle = STROKE_COLOR;
    context.fillStyle = color;
    context.strokeText(text, left, top);
    context.fillText(text, width + left, top);
    const result = { canvas, width, height, left, top, pixels: cost };
    entries.set(key, result);
    pixels += cost;
    return result;
  }

  return {
    bounds(text, color, size) {
      const cached = texture(text, color);
      const scale = size / FONT_SIZE;
      if (cached) return { left: cached.left * scale, right: (cached.width - cached.left) * scale,
        top: cached.top * scale, bottom: (cached.height - cached.top) * scale };
      const metrics = measureContext.measureText(text);
      return { left: metrics.width * scale / 2, right: metrics.width * scale / 2, top: size, bottom: size * .3 };
    },
    draw(target, text, color, size, x, y) {
      const cached = texture(text, color);
      if (!cached) { drawNative(target, text, color, size, x, y); return; }
      const scale = size / FONT_SIZE;
      const left = x - cached.left * scale;
      const top = y - cached.top * scale;
      const width = cached.width * scale;
      const height = cached.height * scale;
      target.drawImage(cached.canvas, 0, 0, cached.width, cached.height, left, top, width, height);
      target.drawImage(cached.canvas, cached.width, 0, cached.width, cached.height, left, top, width, height);
    },
    audit: () => ({ entries: entries.size, pixels, maxEntries, maxPixels, hits, misses, evictions, uncached }),
  };
}
