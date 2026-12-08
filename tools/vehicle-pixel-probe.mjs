// Installed before assets load. This observer retains the exact unlit source
// at each production LOD and records the actual selected drawing source. It
// does not alter any game state or replace a production draw. Cost runs must
// not install it: synchronous pixel readback is correctness instrumentation.
export function installVehiclePixelProbe() {
  const tags = new WeakMap(), ids = new WeakMap();
  const probe = { active: false, calls: [], sources: [], unlit: new Map(), rasters: new Map() };
  globalThis.__vehiclePixelProbe = probe;
  const originalDraw = CanvasRenderingContext2D.prototype.drawImage;

  function rememberUnlit(image, tag) {
    const key = tag.type + ':' + image.width + 'x' + image.height;
    if (probe.unlit.has(key)) return;
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
    const g = canvas.getContext('2d'); originalDraw.call(g, image, 0, 0);
    probe.unlit.set(key, { type: tag.type, canvas, pixels: g.getImageData(0, 0, canvas.width, canvas.height).data });
  }

  CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
    let tag = tags.get(image);
    if (!tag && image.src) {
      const match = image.src.match(/enemy-(technical|transport)-v1\.webp/);
      if (match) { tag = { type: match[1], stage: 0 }; tags.set(image, tag); }
    }
    if (tag?.stage === 0) rememberUnlit(image, tag);
    const result = originalDraw.call(this, image, ...args);
    if (tag && this.canvas.id !== 'game') {
      tags.set(this.canvas, { type: tag.type, stage: tag.stage + 1 });
      // The first resample from the original is the unlit 150/64px LOD.
      // Lighting copies at the original dimensions cannot replace stage zero.
      if (tag.stage === 0 && args.length === 4 && args[0] === 0 && args[1] === 0 &&
          args[2] === this.canvas.width && args[3] === this.canvas.height) rememberUnlit(this.canvas, tag);
    }
    if (tag && probe.active && this.canvas.id === 'game' && args.length === 4) {
      if (!ids.has(image)) { ids.set(image, probe.sources.length); probe.sources.push(image); }
      probe.calls.push({ type: tag.type, sourceId: ids.get(image), width: image.width, height: image.height,
        args, alpha: this.globalAlpha, smoothing: this.imageSmoothingEnabled, quality: this.imageSmoothingQuality });
    }
    return result;
  };
  if (typeof createImageBitmap === 'function') {
    const originalBitmap = createImageBitmap.bind(window);
    window.createImageBitmap = async (...args) => {
      const image = await originalBitmap(...args), tag = tags.get(args[0]);
      if (tag) tags.set(image, tag);
      return image;
    };
  }

  probe.reset = () => { probe.calls.length = 0; probe.rasters.clear(); };
  probe.raster = (call, solid = false) => {
    const key = call.sourceId + ':' + solid + ':' + call.smoothing + ':' + call.quality + ':' + call.args.join(',');
    if (probe.rasters.has(key)) return probe.rasters.get(key);
    const image = solid ? probe.unlit.get(call.type + ':' + call.width + 'x' + call.height)?.canvas : probe.sources[call.sourceId];
    if (!image) throw Error('Missing exact unlit vehicle LOD');
    const [x, y, width, height] = call.args, left = Math.floor(x) - 2, top = Math.floor(y) - 2;
    const canvas = document.createElement('canvas'); canvas.width = Math.ceil(x + width) - left + 2; canvas.height = Math.ceil(y + height) - top + 2;
    const g = canvas.getContext('2d'); g.imageSmoothingEnabled = call.smoothing; g.imageSmoothingQuality = call.quality;
    originalDraw.call(g, image, x - left, y - top, width, height);
    const raster = { left, top, width: canvas.width, height: canvas.height, pixels: g.getImageData(0, 0, canvas.width, canvas.height).data };
    probe.rasters.set(key, raster); return raster;
  };
  probe.alpha = (call, x, y, solid = false) => {
    const raster = probe.raster(call, solid), ix = Math.floor(x - raster.left), iy = Math.floor(y - raster.top);
    return ix < 0 || iy < 0 || ix >= raster.width || iy >= raster.height ? 0 : raster.pixels[(iy * raster.width + ix) * 4 + 3];
  };
  probe.core = (call, x, y, solid = false, radius = .45) => Math.max(probe.alpha(call, x, y, solid),
    probe.alpha(call, x - radius, y, solid), probe.alpha(call, x + radius, y, solid),
    probe.alpha(call, x, y - radius, solid), probe.alpha(call, x, y + radius, solid));
  // A separate diagnostic covers every raster pixel cell intersected by the
  // circular core. Preserve the original five-point witness unchanged; this
  // reveals whether a diagonal cell or subpixel placement explains a failure.
  probe.coreCells = (call, x, y, solid = false, radius = .45) => {
    const cells = []; let maximum = 0;
    for (let iy = Math.floor(y - radius); iy <= Math.floor(y + radius); iy++) for (let ix = Math.floor(x - radius); ix <= Math.floor(x + radius); ix++) {
      const dx = x - Math.max(ix, Math.min(ix + 1, x)), dy = y - Math.max(iy, Math.min(iy + 1, y));
      if (dx * dx + dy * dy > radius * radius) continue;
      const alpha = probe.alpha(call, ix + .5, iy + .5, solid);
      cells.push({ x: ix, y: iy, alpha }); maximum = Math.max(maximum, alpha);
    }
    return { radius, maximum, cells };
  };
  probe.region = (call, x, y, solid = false) => {
    const left = Math.floor(x) - 3, top = Math.floor(y) - 3, alpha = [];
    for (let iy = top; iy < top + 7; iy++) {
      const row = [];
      for (let ix = left; ix < left + 7; ix++) row.push(probe.alpha(call, ix + .5, iy + .5, solid));
      alpha.push(row);
    }
    return { left, top, width: 7, height: 7, alpha };
  };
  probe.solidSpan = (call, x, y) => {
    const raster = probe.raster(call, true), iy = Math.floor(y - raster.top), center = Math.floor(x - raster.left);
    if (iy < 0 || iy >= raster.height || center < 0 || center >= raster.width || raster.pixels[(iy * raster.width + center) * 4 + 3] < 32) return null;
    let left = center, right = center;
    while (left > 0 && raster.pixels[(iy * raster.width + left - 1) * 4 + 3] >= 32) left--;
    while (right + 1 < raster.width && raster.pixels[(iy * raster.width + right + 1) * 4 + 3] >= 32) right++;
    return { left: raster.left + left, right: raster.left + right + 1, y: raster.top + iy + .5 };
  };
}

// Lossless alpha-only calibration, separate from rendered gameplay evidence.
// Keeping the exact loaded masks permits offline contour fitting without
// substituting a different image resampler for the browser's actual LODs.
export async function snapshotVehicleAlpha() {
  const records = [];
  for (const [key, source] of globalThis.__vehiclePixelProbe.unlit) {
    const { canvas, pixels, type } = source, width = canvas.width, height = canvas.height;
    const alpha = new Uint8Array(width * height), rows = [];
    for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[i * 4 + 3];
    for (let y = 0; y < height; y++) {
      const center = Math.floor(width / 2);
      if (alpha[y * width + center] < 32) { rows.push(null); continue; }
      let left = center, right = center;
      while (left > 0 && alpha[y * width + left - 1] >= 32) left--;
      while (right + 1 < width && alpha[y * width + right + 1] >= 32) right++;
      rows.push([left, right + 1]);
    }
    const bytes = new Uint8Array(await new Response(new Blob([alpha]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
    const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', alpha))].map(value => value.toString(16).padStart(2, '0')).join('');
    records.push({ key, type, width, height, alphaSha256: sha, alphaGzipBase64: btoa(binary), centralAlpha32Rows: rows });
  }
  return records;
}
