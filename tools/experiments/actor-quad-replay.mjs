// Diagnostic only. Production does not import this module.
// Record the actual image stream, including transforms/crops/blending, before
// replaying it on either backend. Non-image drawing is explicitly out of scope.
export function normalizeImageRect(width, height, args) {
  let sx = 0, sy = 0, sw = width, sh = height, dx, dy, dw, dh;
  if (args.length === 2) [dx, dy, dw, dh] = [...args, width, height];
  else if (args.length === 4) [dx, dy, dw, dh] = args;
  else if (args.length === 8) [sx, sy, sw, sh, dx, dy, dw, dh] = args;
  else throw Error(`Unsupported drawImage arity: ${args.length + 1}`);
  if (![width, height, sx, sy, sw, sh, dx, dy, dw, dh].every(Number.isFinite)) throw Error('Non-finite image rectangle');
  if (!(width > 0 && height > 0)) throw Error('Empty source image');
  // Negative dimensions grow the rectangle in the other direction; they do
  // not flip source pixels. Clip source overflow proportionally, as Canvas does.
  if (sw < 0) { sx += sw; sw = -sw; }
  if (sh < 0) { sy += sh; sh = -sh; }
  if (dw < 0) { dx += dw; dw = -dw; }
  if (dh < 0) { dy += dh; dh = -dh; }
  if (!sw || !sh || !dw || !dh) return null;
  const left = Math.max(0, sx), top = Math.max(0, sy);
  const right = Math.min(width, sx + sw), bottom = Math.min(height, sy + sh);
  if (!(right > left && bottom > top)) return null;
  return { sx: left, sy: top, sw: right - left, sh: bottom - top,
    dx: dx + (left - sx) * dw / sw, dy: dy + (top - sy) * dh / sh,
    dw: (right - left) * dw / sw, dh: (bottom - top) * dh / sh };
}

export function quadVertices(rect, transform, imageWidth, imageHeight, width, height, alpha) {
  const { a, b, c, d, e, f } = transform;
  const { sx, sy, sw, sh, dx, dy, dw, dh } = rect;
  const corners = [[dx, dy, sx, sy], [dx + dw, dy, sx + sw, sy],
    [dx, dy + dh, sx, sy + sh], [dx + dw, dy + dh, sx + sw, sy + sh]];
  return new Float32Array([0, 1, 2, 2, 1, 3].flatMap(index => {
    const [x, y, u, v] = corners[index];
    return [(a * x + c * y + e) * 2 / width - 1,
      1 - (b * x + d * y + f) * 2 / height, u / imageWidth, v / imageHeight, alpha];
  }));
}

// A separately measured streaming path rebuilds the same vertices in place.
// The original static path above and its draw loop remain the control.
const QUAD_CORNERS = [0, 1, 2, 2, 1, 3];
export function writeQuadVertices(target, offset, rect, transform, imageWidth, imageHeight, width, height, alpha) {
  const { a, b, c, d, e, f } = transform;
  for (const corner of QUAD_CORNERS) {
    const right = corner & 1, bottom = corner >> 1;
    const x = right ? rect.dx + rect.dw : rect.dx, y = bottom ? rect.dy + rect.dh : rect.dy;
    const u = right ? rect.sx + rect.sw : rect.sx, v = bottom ? rect.sy + rect.sh : rect.sy;
    target[offset++] = (a * x + c * y + e) * 2 / width - 1;
    target[offset++] = 1 - (b * x + d * y + f) * 2 / height;
    target[offset++] = u / imageWidth; target[offset++] = v / imageHeight; target[offset++] = alpha;
  }
  return offset;
}

export function createActorCapture(ctx) {
  const capture = { active: false, layerName: null, callName: null, commands: [], images: [], omitted: {}, unsupported: [], clipDepth: 0, stack: [] };
  const identities = new Map(), restores = [];
  const counted = ['fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText',
    'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'ellipse', 'rect', 'roundRect',
    'bezierCurveTo', 'quadraticCurveTo', 'createLinearGradient', 'createRadialGradient'];
  function replace(name, wrap) {
    const descriptor = Object.getOwnPropertyDescriptor(ctx, name), original = ctx[name];
    ctx[name] = wrap(original);
    restores.push(() => { if (descriptor) Object.defineProperty(ctx, name, descriptor); else delete ctx[name]; });
  }
  capture.layer = (name, draw) => {
    const previous = capture.layerName;
    capture.layerName = name;
    try { return draw(); } finally { capture.layerName = previous; }
  };
  capture.tag = (name, draw) => {
    const previous = capture.callName;
    capture.callName = name;
    try { return draw(); } finally { capture.callName = previous; }
  };
  capture.begin = () => {
    if (capture.active) throw Error('Already recording');
    capture.active = true;
    replace('save', original => function (...args) { capture.stack.push(capture.clipDepth); return original.apply(this, args); });
    replace('restore', original => function (...args) { capture.clipDepth = capture.stack.pop() ?? 0; return original.apply(this, args); });
    replace('clip', original => function (...args) { capture.clipDepth++; return original.apply(this, args); });
    for (const name of counted) replace(name, original => function (...args) {
      if (capture.layerName) {
        const key = `${capture.layerName}:${name}`;
        capture.omitted[key] = (capture.omitted[key] || 0) + 1;
      }
      return original.apply(this, args);
    });
    replace('drawImage', original => function (image, ...args) {
      if (capture.layerName) {
        let id = identities.get(image);
        if (id === undefined) {
          id = capture.images.length; identities.set(image, id);
          capture.images.push({ id, image, width: image.width, height: image.height,
            constructor: image.constructor.name, src: image.currentSrc || image.src || null });
        }
        const matrix = this.getTransform();
        const command = { layer: capture.layerName, call: capture.callName, image: id, args,
          transform: Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map(key => [key, matrix[key]])),
          alpha: this.globalAlpha, composite: this.globalCompositeOperation,
          smoothing: this.imageSmoothingEnabled, quality: this.imageSmoothingQuality,
          filter: this.filter, shadow: { color: this.shadowColor, blur: this.shadowBlur, x: this.shadowOffsetX, y: this.shadowOffsetY },
          clipDepth: capture.clipDepth };
        if (command.clipDepth || command.filter !== 'none' || !/^rgba\(0,\s*0,\s*0,\s*0\)$/.test(command.shadow.color)) {
          capture.unsupported.push({ index: capture.commands.length, reason: 'clip, filter or shadow', command });
        }
        if (!['source-over', 'lighter', 'screen'].includes(command.composite)) {
          capture.unsupported.push({ index: capture.commands.length, reason: 'composite', composite: command.composite });
        }
        capture.commands.push(command);
      }
      return original.call(this, image, ...args);
    });
  };
  capture.finish = () => {
    if (capture.stack.length || capture.clipDepth) capture.unsupported.push({ reason: 'unbalanced state/clip', depth: capture.stack.length, clip: capture.clipDepth });
    for (const restore of restores.reverse()) restore();
    capture.active = false;
    return capture;
  };
  return capture;
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  return canvas;
}

export async function canonicalImages(images) {
  const result = [];
  for (const source of images) {
    const canvas = makeCanvas(source.width, source.height), ctx = canvas.getContext('2d', { colorSpace: 'srgb' });
    ctx.drawImage(source.image, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const hash = await crypto.subtle.digest('SHA-256', pixels);
    result.push({ ...source, canonical: canvas,
      pixelSha256: [...new Uint8Array(hash)].map(value => value.toString(16).padStart(2, '0')).join('') });
  }
  return result;
}

export function canvasReplay(commands, images, width, height, options = {}) {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d', { alpha: true, colorSpace: 'srgb', desynchronized: Boolean(options.desynchronized) });
  const prepared = commands.map(command => ({ ...command,
    source: options.originalImages ? images[command.image].image : images[command.image].canonical }));
  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, width, height);
    let transform = null, alpha = 1, composite = 'source-over';
    let smoothing = ctx.imageSmoothingEnabled, quality = ctx.imageSmoothingQuality;
    for (const command of prepared) {
      const t = command.transform;
      if (!transform || t.a !== transform.a || t.b !== transform.b || t.c !== transform.c ||
          t.d !== transform.d || t.e !== transform.e || t.f !== transform.f) {
        ctx.setTransform(t.a, t.b, t.c, t.d, t.e, t.f); transform = t;
      }
      if (alpha !== command.alpha) ctx.globalAlpha = alpha = command.alpha;
      if (composite !== command.composite) ctx.globalCompositeOperation = composite = command.composite;
      if (smoothing !== command.smoothing) ctx.imageSmoothingEnabled = smoothing = command.smoothing;
      if (quality !== command.quality) ctx.imageSmoothingQuality = quality = command.quality;
      ctx.drawImage(command.source, ...command.args);
    }
  }
  return { canvas, ctx, draw, attributes: ctx.getContextAttributes() };
}

export function webglReplay(commands, images, width, height, options = {}) {
  const canvas = makeCanvas(width, height), failures = [];
  const requested = { alpha: true, premultipliedAlpha: true, antialias: true,
    depth: false, stencil: false, preserveDrawingBuffer: false };
  canvas.addEventListener('webglcontextcreationerror', event => failures.push(event.statusMessage));
  const gl = canvas.getContext('webgl2', requested) || canvas.getContext('webgl', requested);
  if (!gl) return { available: false, failures, requested };
  const version = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? 2 : 1;
  const fragmentPrecision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision > 0 ? 'highp' : 'mediump';
  const vertex = `attribute vec2 a_position;attribute vec2 a_uv;attribute float a_alpha;
    varying ${fragmentPrecision} vec2 v_uv;varying ${fragmentPrecision} float v_alpha;
    void main(){gl_Position=vec4(a_position,0.0,1.0);v_uv=a_uv;v_alpha=a_alpha;}`;
  const fragment = `precision ${fragmentPrecision} float;uniform sampler2D u_image;
    varying ${fragmentPrecision} vec2 v_uv;varying ${fragmentPrecision} float v_alpha;
    void main(){gl_FragColor=texture2D(u_image,v_uv)*v_alpha;}`;
  const compile = (type, source) => {
    const shader = gl.createShader(type); gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const program = gl.createProgram(), vs = compile(gl.VERTEX_SHADER, vertex), fs = compile(gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.deleteShader(vs); gl.deleteShader(fs); gl.useProgram(program);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  // Canvas sources, rather than ImageBitmaps, make these pixel-store options
  // effective. WebGL explicitly ignores them for ImageBitmap uploads.
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const textures = images.map(source => {
    const texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source.canonical);
    return texture;
  });
  const batches = [], data = [], streamedQuads = options.dynamicVertices ? [] : null;
  for (const command of commands) {
    if (!['source-over', 'lighter', 'screen'].includes(command.composite)) throw Error(`Unsupported blend ${command.composite}`);
    const image = images[command.image], rect = normalizeImageRect(image.width, image.height, command.args);
    if (!rect) continue;
    const vertices = quadVertices(rect, command.transform, image.width, image.height, width, height, command.alpha);
    if (streamedQuads) streamedQuads.push({ rect, transform: command.transform, imageWidth: image.width, imageHeight: image.height, alpha: command.alpha });
    const key = `${command.image}:${command.composite}:${command.smoothing}`;
    let batch = batches.at(-1);
    if (!batch || batch.key !== key) {
      batch = { key, first: data.length / 5, count: 0, image: command.image,
        composite: command.composite, smoothing: command.smoothing };
      batches.push(batch);
    }
    data.push(...vertices); batch.count += 6;
  }
  const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const vertexData = new Float32Array(data);
  gl.bufferData(gl.ARRAY_BUFFER, vertexData, streamedQuads ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
  for (const [name, count, offset] of [['a_position', 2, 0], ['a_uv', 2, 8], ['a_alpha', 1, 16]]) {
    const location = gl.getAttribLocation(program, name); gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, count, gl.FLOAT, false, 20, offset);
  }
  gl.uniform1i(gl.getUniformLocation(program, 'u_image'), 0);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND);
  gl.viewport(0, 0, width, height); gl.clearColor(0, 0, 0, 0);
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const metadata = { available: true, requested, attributes: gl.getContextAttributes(), version,
    vendor: gl.getParameter(gl.VENDOR), renderer: gl.getParameter(gl.RENDERER),
    unmaskedVendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : null,
    unmaskedRenderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
    shadingLanguageVersion: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    commands: commands.length, quads: data.length / 30, orderedBatches: batches.length,
    vertexMode: streamedQuads ? 'rebuild-and-upload-every-draw' : 'static-upload-once', vertexBufferBytes: vertexData.byteLength,
    vertexScope: streamedQuads ? 'All affine-transformed corners/UVs are rebuilt from frozen input matrices/rectangles, then bufferSubData uploads the full DYNAMIC_DRAW buffer. World projection, sprite selection, changing-pose costs and physics are not measured.' : 'Frozen vertices uploaded once.',
    shaderPrecision: fragmentPrecision,
    filtering: 'Actual Canvas smoothing quality recorded; GL uses linear or nearest filtering without mipmaps.', failures };
  let boundImage = -1, blend = null;
  const textureSmoothing = images.map(() => true);
  function draw() {
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const batch of batches) {
      if (boundImage !== batch.image) { gl.bindTexture(gl.TEXTURE_2D, textures[batch.image]); boundImage = batch.image; }
      if (textureSmoothing[batch.image] !== batch.smoothing) {
        const filter = batch.smoothing ? gl.LINEAR : gl.NEAREST;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        textureSmoothing[batch.image] = batch.smoothing;
      }
      if (blend !== batch.composite) {
        if (batch.composite === 'lighter') gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE);
        else if (batch.composite === 'screen') gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        else gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        blend = batch.composite;
      }
      gl.drawArrays(gl.TRIANGLES, batch.first, batch.count);
    }
  }
  function dispose() {
    for (const texture of textures) gl.deleteTexture(texture);
    gl.deleteBuffer(buffer); gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  function drawWithVertexUpload() {
    let offset = 0;
    for (const quad of streamedQuads) offset = writeQuadVertices(vertexData, offset, quad.rect, quad.transform,
      quad.imageWidth, quad.imageHeight, width, height, quad.alpha);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertexData);
    draw();
  }
  return { ...metadata, metadata, gl, canvas, draw: streamedQuads ? drawWithVertexUpload : draw, dispose };
}

export function comparePixels(a, b) {
  if (a.length !== b.length || a.length % 4) throw Error('Pixel dimensions differ');
  let changed = 0, over1 = 0, over4 = 0, max = 0, sum = 0, covered = 0, interior = 0, interiorSum = 0, interiorMax = 0;
  for (let index = 0; index < a.length; index += 4) {
    let pixelMax = 0;
    const inside = a[index + 3] >= 250 && b[index + 3] >= 250;
    if (a[index + 3] || b[index + 3]) covered++;
    for (let channel = 0; channel < 4; channel++) {
      const delta = Math.abs(a[index + channel] - b[index + channel]);
      pixelMax = Math.max(pixelMax, delta); max = Math.max(max, delta); sum += delta;
      if (inside) { interiorSum += delta; interiorMax = Math.max(interiorMax, delta); }
    }
    if (pixelMax) changed++;
    if (pixelMax > 1) over1++;
    if (pixelMax > 4) over4++;
    if (inside) interior++;
  }
  return { pixels: a.length / 4, covered, changed, over1, over4, maximumChannelDifference: max,
    meanAbsoluteChannelDifference: sum / a.length, opaqueInteriorPixels: interior,
    opaqueInteriorMeanAbsoluteChannelDifference: interior ? interiorSum / (interior * 4) : 0,
    opaqueInteriorMaximumChannelDifference: interiorMax };
}

export function readSurface(canvas, background = null) {
  const copy = makeCanvas(canvas.width, canvas.height), ctx = copy.getContext('2d', { colorSpace: 'srgb' });
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, copy.width, copy.height); }
  ctx.drawImage(canvas, 0, 0);
  return { canvas: copy, pixels: ctx.getImageData(0, 0, copy.width, copy.height).data };
}
