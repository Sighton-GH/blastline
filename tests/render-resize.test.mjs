import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
function extract(name) {
  const match = source.match(new RegExp(`^function ${name}\\([^]*?^}`, 'm'));
  assert.ok(match, `expected the production ${name} function`);
  return match[0];
}

function renderer() {
  const writes = [];
  const environmentCanvas = new Proxy({ width: 800, height: 600 }, {
    set(target, property, value) { writes.push(property); target[property] = value; return true; },
  });
  return new Function('environmentCanvas', 'writes', `
    let W = 800, H = 600, innerWidth = 800, innerHeight = 600, devicePixelRatio = 1;
    let backgroundDpr = 1, DPR = 1, renderQualityScale = 1, environmentDirty = false, sceneProjection;
    const canvas = { style: {}, dataset: {} }, ctx = { setTransform() {} };
    const createProjection = () => ({}), refreshEngagementY = () => {};
    const run = {};
    ${extract('configureRenderSurface')}
    const fitHome = () => {};
    ${extract('resize')}
    return {
      scale(value) { renderQualityScale = value; configureRenderSurface(); },
      viewport(width, height, dpr) { innerWidth = width; innerHeight = height; devicePixelRatio = dpr; resize(); },
      ready() { environmentDirty = false; writes.length = 0; },
      snapshot() { return { environmentDirty, backing: [environmentCanvas.width, environmentCanvas.height], writes: [...writes], scale: DPR }; },
    };
  `)(environmentCanvas, writes);
}

test('changing combat render quality keeps the static bridge backing and snapshot', () => {
  const runtime = renderer();
  runtime.scale(.72);
  assert.deepEqual(runtime.snapshot(), { environmentDirty: false, backing: [800, 600], writes: [], scale: .72 });
});

test('viewport changes still invalidate the static projection even at equal backing dimensions', () => {
  const runtime = renderer();
  runtime.viewport(800, 600, .25);
  assert.deepEqual(runtime.snapshot(), { environmentDirty: true, backing: [200, 150], writes: ['width', 'height'], scale: .25 });
  runtime.ready();
  runtime.viewport(801, 600, .25);
  assert.deepEqual(runtime.snapshot(), { environmentDirty: true, backing: [200, 150], writes: [], scale: .25 });
});
