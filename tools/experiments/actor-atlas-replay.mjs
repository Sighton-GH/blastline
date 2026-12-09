// Isolated diagnostic. No production import, sprite scaling or command culling.
import { normalizeImageRect, webglReplay } from './actor-quad-replay.mjs';

export function planActorAtlas(images, { padding = 2, maxSize = 2048 } = {}) {
  if (!Number.isInteger(padding) || padding < 1 || !Number.isFinite(maxSize) || maxSize < 1) throw Error('Invalid atlas limits');
  const rectangles = images.map((image, index) => {
    if (!Number.isInteger(image.width) || !Number.isInteger(image.height) || image.width < 1 || image.height < 1) throw Error('Invalid source dimensions');
    return { index, width: image.width, height: image.height, paddedWidth: image.width + padding * 2, paddedHeight: image.height + padding * 2 };
  }).sort((a, b) => b.paddedHeight - a.paddedHeight || b.paddedWidth - a.paddedWidth || a.index - b.index);
  if (!rectangles.length) throw Error('No images to pack');
  const requiredArea = rectangles.reduce((sum, rectangle) => sum + rectangle.paddedWidth * rectangle.paddedHeight, 0);
  const largestWidth = Math.max(...rectangles.map(rectangle => rectangle.paddedWidth));
  const largestHeight = Math.max(...rectangles.map(rectangle => rectangle.paddedHeight));
  const sizes = [];
  for (let value = 1; value <= maxSize; value *= 2) sizes.push(value);
  const candidates = sizes.flatMap(width => sizes.map(height => ({ width, height })))
    .filter(size => size.width >= largestWidth && size.height >= largestHeight && size.width * size.height >= requiredArea)
    .sort((a, b) => a.width * a.height - b.width * b.height || Math.max(a.width, a.height) - Math.max(b.width, b.height) || a.width - b.width);
  for (const candidate of candidates) {
    let x = 0, y = 0, rowHeight = 0;
    const slots = Array(images.length); let fits = true;
    for (const rectangle of rectangles) {
      if (x + rectangle.paddedWidth > candidate.width) { x = 0; y += rowHeight; rowHeight = 0; }
      if (y + rectangle.paddedHeight > candidate.height) { fits = false; break; }
      slots[rectangle.index] = { image: rectangle.index, x: x + padding, y: y + padding,
        width: rectangle.width, height: rectangle.height, outerLeft: x, outerTop: y,
        outerRight: x + rectangle.paddedWidth, outerBottom: y + rectangle.paddedHeight };
      x += rectangle.paddedWidth; rowHeight = Math.max(rowHeight, rectangle.paddedHeight);
    }
    if (fits) return { ...candidate, padding, maxSize, slots, paddedSourceTexels: requiredArea,
      sourceTexels: images.reduce((sum, image) => sum + image.width * image.height, 0), rgbaBytes: candidate.width * candidate.height * 4 };
  }
  throw Error(`All original images plus ${padding}px borders do not fit one atlas bounded by ${maxSize}px; no rescaling or omission is permitted`);
}

export function atlasImageCommands(commands, images, plan) {
  return commands.map(command => {
    const source = images[command.image], slot = plan.slots[command.image];
    if (!source || !slot) throw Error('Atlas source identity missing');
    const rect = normalizeImageRect(source.width, source.height, command.args);
    // Preserve even no-op commands in the record; the ordinary GL control also
    // skips only zero-area source/destination rectangles at vertex construction.
    const args = rect ? [slot.x + rect.sx, slot.y + rect.sy, rect.sw, rect.sh, rect.dx, rect.dy, rect.dw, rect.dh] : [0, 0, 0, 0, 0, 0, 0, 0];
    return { ...command, image: 0, atlasOriginalImage: command.image, args };
  });
}

export function buildActorAtlas(images, options = {}) {
  const plan = planActorAtlas(images, options), canvas = document.createElement('canvas');
  canvas.width = plan.width; canvas.height = plan.height;
  const ctx = canvas.getContext('2d', { alpha: true, colorSpace: 'srgb' });
  ctx.imageSmoothingEnabled = false;
  for (const slot of plan.slots) {
    const image = images[slot.image].canonical;
    if (!image) throw Error('Atlas needs the pixel-verified canonical source');
    const { x, y, width: w, height: h } = slot, p = plan.padding;
    ctx.drawImage(image, x, y);
    // Extrude exact edge texels into disjoint guard rectangles. Transparent
    // edges retain their alpha; opaque edges retain clamp-to-edge sampling.
    ctx.drawImage(image, 0, 0, w, 1, x, y - p, w, p);
    ctx.drawImage(image, 0, h - 1, w, 1, x, y + h, w, p);
    ctx.drawImage(image, 0, 0, 1, h, x - p, y, p, h);
    ctx.drawImage(image, w - 1, 0, 1, h, x + w, y, p, h);
    ctx.drawImage(image, 0, 0, 1, 1, x - p, y - p, p, p);
    ctx.drawImage(image, w - 1, 0, 1, 1, x + w, y - p, p, p);
    ctx.drawImage(image, 0, h - 1, 1, 1, x - p, y + h, p, p);
    ctx.drawImage(image, w - 1, h - 1, 1, 1, x + w, y + h, p, p);
  }
  return { plan, canvas, ctx };
}

export function atlasPixelAudit(atlas, images) {
  const pixels = atlas.ctx.getImageData(0, 0, atlas.canvas.width, atlas.canvas.height).data;
  let interiorChangedPixels = 0, guardChangedPixels = 0, maximumChannelDifference = 0, checkedInteriorPixels = 0, checkedGuardPixels = 0;
  for (const slot of atlas.plan.slots) {
    const image = images[slot.image].canonical;
    const source = image.getContext('2d').getImageData(0, 0, slot.width, slot.height).data;
    for (let y = -atlas.plan.padding; y < slot.height + atlas.plan.padding; y++) {
      for (let x = -atlas.plan.padding; x < slot.width + atlas.plan.padding; x++) {
        const sx = Math.max(0, Math.min(slot.width - 1, x)), sy = Math.max(0, Math.min(slot.height - 1, y));
        const a = (sy * slot.width + sx) * 4, b = ((slot.y + y) * atlas.plan.width + slot.x + x) * 4;
        let changed = false;
        for (let c = 0; c < 4; c++) { const delta = Math.abs(source[a + c] - pixels[b + c]); if (delta) changed = true; maximumChannelDifference = Math.max(maximumChannelDifference, delta); }
        const guard = x < 0 || y < 0 || x >= slot.width || y >= slot.height;
        if (guard) { checkedGuardPixels++; if (changed) guardChangedPixels++; }
        else { checkedInteriorPixels++; if (changed) interiorChangedPixels++; }
      }
    }
  }
  return { interiorChangedPixels, guardChangedPixels, maximumChannelDifference, checkedInteriorPixels, checkedGuardPixels };
}

export function webglAtlasReplay(commands, images, width, height, options = {}) {
  const maxSize = Math.min(options.maxAtlasSize || 2048, options.maxTextureSize || 2048);
  const atlas = buildActorAtlas(images, { padding: options.padding ?? 2, maxSize });
  const translated = atlasImageCommands(commands, images, atlas.plan);
  const gpu = webglReplay(translated, [{ width: atlas.plan.width, height: atlas.plan.height, canonical: atlas.canvas }], width, height,
    { dynamicVertices: Boolean(options.dynamicVertices) });
  if (gpu.available) gpu.metadata = { ...gpu.metadata, textureLayout: 'single padded atlas', originalImages: images.length,
    atlas: atlas.plan, cropScope: 'Original source clipping and destination rectangles retained. Full-image edges are extruded; internal source crop filtering matches the existing GL control, not a new Canvas-equivalence claim.' };
  return { ...gpu, atlas, translatedCommands: translated };
}
