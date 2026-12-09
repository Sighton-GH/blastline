import test from 'node:test';
import assert from 'node:assert/strict';
import { planActorAtlas, atlasImageCommands } from '../tools/experiments/actor-atlas-replay.mjs';
import { quadVertices, writeQuadVertices, normalizeImageRect } from '../tools/experiments/actor-quad-replay.mjs';

test('atlas preserves every source dimension and has disjoint guarded rectangles', () => {
  const images = Array.from({ length: 68 }, (_, index) => ({ width: 30 + index * 37 % 330, height: 20 + index * 23 % 320 }));
  const plan = planActorAtlas(images, { padding: 2, maxSize: 2048 });
  assert.equal(plan.slots.length, images.length);
  for (const slot of plan.slots) {
    assert.equal(slot.width, images[slot.image].width); assert.equal(slot.height, images[slot.image].height);
    assert.ok(slot.outerLeft >= 0 && slot.outerTop >= 0 && slot.outerRight <= plan.width && slot.outerBottom <= plan.height);
    assert.equal(slot.x - slot.outerLeft, 2); assert.equal(slot.y - slot.outerTop, 2);
    for (const other of plan.slots) if (other.image !== slot.image) {
      assert.ok(slot.outerRight <= other.outerLeft || other.outerRight <= slot.outerLeft || slot.outerBottom <= other.outerTop || other.outerBottom <= slot.outerTop);
    }
  }
  assert.deepEqual(planActorAtlas(images, { padding: 2, maxSize: 2048 }), plan);
});

test('atlas refuses impossible memory/context limits instead of shrinking or omitting images', () => {
  assert.throws(() => planActorAtlas([{ width: 1024, height: 1 }], { padding: 2, maxSize: 1024 }), /no rescaling or omission/);
  assert.throws(() => planActorAtlas([{ width: 0, height: 1 }]));
  assert.throws(() => planActorAtlas([{ width: 1, height: 1 }], { padding: 0 }));
});

test('atlas UV remapping retains original clipping, negative rectangles, transforms, blend order and alpha', () => {
  const images = [{ width: 100, height: 80 }, { width: 60, height: 90 }];
  const plan = planActorAtlas(images, { padding: 3, maxSize: 512 });
  const commands = [
    { image: 1, args: [5, 7, 20, 30], alpha: .2, composite: 'source-over', smoothing: true, transform: { a: 1, b: 0, c: 0, d: 1, e: 4, f: 8 } },
    { image: 0, args: [-10, -20, 120, 120, 5, 7, 240, 120], alpha: .7, composite: 'lighter', smoothing: true, transform: { a: .7, b: .3, c: -.3, d: .7, e: 30, f: 90 } },
    { image: 1, args: [50, 60, -30, -40, 100, 200, -60, -80], alpha: 1, composite: 'screen', smoothing: false, transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } },
  ];
  const mapped = atlasImageCommands(commands, images, plan);
  assert.equal(mapped.length, commands.length);
  for (let i = 0; i < commands.length; i++) {
    const command = commands[i], original = normalizeImageRect(images[command.image].width, images[command.image].height, command.args);
    const slot = plan.slots[command.image];
    assert.deepEqual(mapped[i].args, [slot.x + original.sx, slot.y + original.sy, original.sw, original.sh, original.dx, original.dy, original.dw, original.dh]);
    assert.equal(mapped[i].alpha, command.alpha); assert.equal(mapped[i].composite, command.composite);
    assert.equal(mapped[i].smoothing, command.smoothing); assert.equal(mapped[i].transform, command.transform);
    assert.equal(mapped[i].atlasOriginalImage, command.image); assert.equal(mapped[i].image, 0);
  }
});

test('streaming in-place vertices are byte-identical to the existing static control', () => {
  for (let index = 0; index < 100; index++) {
    const rect = { sx: index % 7 + .3, sy: index % 13, sw: 50.7, sh: 88.2, dx: -40 + index, dy: 90 - index, dw: 30.1, dh: 70.4 };
    const transform = { a: .72, b: Math.sin(index) * .2, c: -Math.sin(index) * .2, d: .72, e: index / 3, f: index / 7 };
    const expected = quadVertices(rect, transform, 190, 256, 983, 553, .123 + index / 200);
    const actual = new Float32Array(36); actual.fill(99);
    assert.equal(writeQuadVertices(actual, 3, rect, transform, 190, 256, 983, 553, .123 + index / 200), 33);
    assert.deepEqual(new Uint8Array(actual.buffer, 12, expected.byteLength), new Uint8Array(expected.buffer));
    assert.deepEqual([...actual.slice(0, 3), ...actual.slice(33)], [99, 99, 99, 99, 99, 99]);
  }
});
