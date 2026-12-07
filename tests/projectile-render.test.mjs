import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjection, roadHalfWidth } from '../src/projection.mjs';
import { projectileRenderGeometry } from '../src/projectile-render.mjs';

test('ordinary and Ordnance tracers retain travel length at exact fixed-step alpha zero', () => {
  for (const viewport of [[320,568],[390,844],[1365,768],[1920,1080]]) {
    const projection = createProjection(...viewport);
    for (const kind of ['rifle','ordnance']) {
      const shot = { previousX: .1, previousY: .8, x:.1, y:.78, vx:0, vy:-1.2, age:.3, kind, radius:kind==='ordnance'?.01:.004 };
      for (const alpha of [0,.01,.5,1]) {
        const geometry = projectileRenderGeometry(projection,shot,alpha);
        assert.ok(geometry.tail.y > geometry.head.y, `${viewport} ${kind} alpha=${alpha}`);
        assert.ok(Math.abs(geometry.radius - Math.max(.45, shot.radius*roadHalfWidth(projection,geometry.y))) < 1e-9);
      }
    }
  }
});

test('fresh projectile starts at muzzle without a trail extending behind the weapon', () => {
  const shot={previousX:0,previousY:.8,x:0,y:.8,vx:0,vy:-1,age:0,radius:.01};
  const geometry=projectileRenderGeometry(createProjection(390,844),shot,1);
  assert.deepEqual(geometry.head,geometry.tail);
});
