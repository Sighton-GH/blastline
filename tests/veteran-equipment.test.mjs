import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createVeteranSprite, createVeteranFallbackEquipment, veteranEquipmentGeometry } from '../src/veteran-equipment.mjs';
import { SQUAD_MUZZLE_ANCHORS, spriteMuzzle } from '../src/projectiles.mjs';
import { createProjection, projectGround } from '../src/projection.mjs';

function recordedCanvas() {
  const canvas = { width: 0, height: 0, images: [], bores: [], paintLayers: [] }, stack = [];
  let transform = { sx: 1, sy: 1, x: 0, y: 0 };
  const noop = () => {};
  const g = {
    globalCompositeOperation: 'source-over',
    save() { stack.push({ ...transform, fillStyle: this.fillStyle, composite: this.globalCompositeOperation }); },
    restore() { const previous = stack.pop(); this.fillStyle = previous.fillStyle; this.globalCompositeOperation = previous.composite; transform = previous; },
    translate(x, y) { transform.x += transform.sx * x; transform.y += transform.sy * y; },
    scale(x, y) { transform.sx *= x; transform.sy *= y; },
    drawImage(...args) { canvas.images.push(args); },
    ellipse(x, y, rx, ry) {
      if (this.fillStyle === '#07141d') canvas.bores.push({ x: transform.x + transform.sx * x,
        y: transform.y + transform.sy * y, rx: transform.sx * rx, ry: transform.sy * ry });
    },
    createLinearGradient: () => ({ addColorStop() {} }),
    fill() { canvas.paintLayers.push({ color: this.fillStyle, composite: this.globalCompositeOperation }); },
    beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, stroke: noop, roundRect: noop, fillRect: noop,
  };
  canvas.getContext = () => g;
  return canvas;
}

const sourceDimensions = [[153, 272], [155, 252], [144, 271], [154, 264]];

test('equipped frames preserve every body pixel placement and the original height/pivot at all LODs', () => {
  for (const [frame, [width, height]] of sourceDimensions.entries()) for (const targetHeight of [height, 190, 80]) {
    const original = { width: Math.round(width * targetHeight / height), height: targetHeight };
    const untouched = { ...original };
    const equipped = createVeteranSprite(original, frame, recordedCanvas);
    const geometry = veteranEquipmentGeometry(original.width, original.height, frame);
    assert.deepEqual(original, untouched);
    assert.equal(equipped.height, original.height);
    assert.equal(equipped.width - original.width, geometry.pad * 2);
    assert.deepEqual(equipped.images, [[original, geometry.pad, 0]], 'body is copied once without a crop or resize');
    assert.equal(geometry.pad + original.width / 2, equipped.width / 2, 'bottom-centre pivot is unchanged');
    assert.equal(equipped.bores.length, 2);
    for (let i = 0; i < 2; i++) {
      const bore = equipped.bores[i], tip = geometry.tips[i];
      assert.ok(Math.abs(bore.x - tip.x) < 1e-10 && Math.abs(bore.y - tip.y) < 1e-10);
      assert.ok(bore.x - bore.rx > 0 && bore.x + bore.rx < equipped.width, 'padded left muzzle is not cropped');
      assert.ok(bore.y - bore.ry > 0 && bore.y + bore.ry < equipped.height);
    }
  }
});

test('painted bore centres match the actual runtime squadMuzzle transform through animation and lean', () => {
  const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
  const actual = source.match(/function squadMuzzle\([^]*?\n}/)?.[0];
  assert.ok(actual);
  for (const [width, height] of [[390, 844], [1365, 768]]) for (const lean of [-.06, 0, .06])
    for (const [frame, [imageWidth, imageHeight]] of sourceDimensions.entries()) {
      const sceneProjection = createProjection(width, height), slot = { y: .955, phase: frame * .3 };
      const run = { waveTime: .2, bossTime: .4, player: { _visualLean: lean } };
      const context = { sceneProjection, run, SQUAD_MUZZLE_ANCHORS, spriteMuzzle, Math,
        soldierHeightAt: () => 100, squadSlotWorldX: () => .2, squadAnimationFrame: () => frame };
      vm.createContext(context); vm.runInContext(actual, context);
      const equipped = createVeteranSprite({ width: imageWidth, height: imageHeight }, frame, recordedCanvas);
      const ground = projectGround(sceneProjection, .2, slot.y), drawnHeight = 138;
      const bob = Math.sin((run.waveTime + run.bossTime) * 10.5 + slot.phase) * drawnHeight * .016 + drawnHeight * .012;
      for (const [i, barrel] of [-1, 1].entries()) {
        const bore = equipped.bores[i], dx = (bore.x - equipped.width / 2) / equipped.height * drawnHeight;
        const dy = (bore.y - equipped.height) / equipped.height * drawnHeight;
        const actualMuzzle = context.squadMuzzle(slot, true, barrel);
        assert.ok(Math.abs(actualMuzzle.screenX - (ground.x + dx * Math.cos(lean) - dy * Math.sin(lean))) < 1e-8);
        assert.ok(Math.abs(actualMuzzle.screenY - (ground.y + bob + dx * Math.sin(lean) + dy * Math.cos(lean))) < 1e-8);
      }
    }
});

test('missing-image equipment keeps both real bore centres inside all four bounded fallback surfaces', () => {
  for (let frame = 0; frame < 4; frame++) {
    const surface = createVeteranFallbackEquipment(frame, recordedCanvas);
    assert.equal(surface.images.length, 0);
    assert.equal(surface.bores.length, 2);
    assert.equal(surface.height, 256);
    assert.ok(surface.width <= 190);
    for (const [i, barrel] of [-1, 1].entries()) {
      const bore = surface.bores[i], anchor = SQUAD_MUZZLE_ANCHORS[frame];
      assert.ok(Math.abs((bore.x - surface.width / 2) / surface.height - (anchor.x + barrel * .055)) < 1e-10);
      assert.ok(Math.abs(bore.y / surface.height - (1 + anchor.y)) < 1e-10);
      assert.ok(bore.x - bore.rx > 0 && bore.x + bore.rx < surface.width);
    }
  }
});

test('the carry grip stays behind the hand and its contact shadow cannot paint transparent space', () => {
  const equipped = createVeteranSprite({ width: 153, height: 272 }, 0, recordedCanvas);
  assert.equal(equipped.paintLayers.filter(layer => layer.composite === 'destination-over').length, 2);
  const contacts = equipped.paintLayers.filter(layer => layer.color === 'rgba(3,10,15,.24)');
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].composite, 'source-atop');
  assert.equal(equipped.paintLayers.at(-1).composite, 'source-over');
  assert.equal(equipped.getContext('2d').globalCompositeOperation, 'source-over');
});
