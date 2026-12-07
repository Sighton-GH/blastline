import test from 'node:test';
import assert from 'node:assert/strict';
import { depthCell, segmentCircleTime, findAimTarget, collectProjectileHits, bossCrossingTime, fullVolleySize } from '../src/combat-geometry.mjs';

const count = 32;
const enemy = (id, x, y, extra = {}) => ({ id, x, y, scale: 1, ...extra });
const index = (entries) => {
  const buckets = Array.from({length: 3*count}, () => []);
  for (const e of entries) buckets[(e.x <= -.29 ? 0 : e.x <= .29 ? 1 : 2)*count + depthCell(e.y, count)].push(e);
  return buckets;
};

test('continuous collision catches fast, reverse, diagonal and moving-target crossings', () => {
  assert.ok(segmentCircleTime(0,.1,0,-.1,.038) < 1);
  assert.ok(segmentCircleTime(0,-.1,0,.1,.038) < 1);
  assert.ok(segmentCircleTime(-.1,-.1,.1,.1,.038) < 1);
  assert.equal(segmentCircleTime(.1,.1,.1,-.1,.038), Infinity);
  assert.equal(segmentCircleTime(0,0,0,0,.038), 0);
  const a = enemy(1,.31,.51);
  const b = enemy(2,.25,.43);
  const c = enemy(3,.30,.47,{charmed:true});
  const shot = {previousX:.30,previousY:.59,x:.27,y:.38,lastHitId:-1};
  const hits = collectProjectileHits(index([b,c,a]),count,shot,.04,.1,[]);
  assert.deepEqual(hits.map(h=>h.enemy.id),[1,2]);
  shot.hitIds=[1];
  assert.deepEqual(collectProjectileHits(index([b,c,a]),count,shot,.04,.1,[]).map(h=>h.enemy.id),[2]);
  const moving = enemy(4,.10,.5,{previousX:-.10,previousY:.5});
  assert.equal(collectProjectileHits(index([moving]),count,{previousX:0,previousY:.5,x:0,y:.5,lastHitId:-1},.04,.25,[]).length,1);
});

test('indexed aim matches brute force across lanes and ignores allies and dead targets', () => {
  let seed = 7;
  const random = () => {seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed / 2**32;};
  const entries = Array.from({length:220},(_,i)=> {
    const lane=i%3;
    return enemy(i,[-.58,0,.58][lane]+(random()-.5)*.48,random()*.9,{dead:i%13===0,charmed:i%17===0});
  });
  const buckets = index(entries);
  for(let i=0;i<1000;i++){
    const bullet={x:random()*1.8-.9,y:random()};
    const expected=entries.filter(e=>!e.dead&&!e.charmed&&e.y>=.04&&e.y<bullet.y&&Math.abs(e.x-bullet.x)<=.10)
      .sort((a,b)=>b.y-a.y||a.id-b.id)[0]||null;
    assert.equal(findAimTarget(buckets,count,bullet,.04)?.id??null,expected?.id??null);
  }
});

test('boss crossing uses interpolated horizontal position and full volleys count every barrel', () => {
  const boss={x:0,y:.5,previousX:0,previousY:.5};
  assert.equal(bossCrossingTime({previousX:-.2,previousY:.6,x:.2,y:.4},boss),.5);
  assert.equal(bossCrossingTime({previousX:.2,previousY:.6,x:.3,y:.4},boss),Infinity);
  assert.equal(fullVolleySize(60,20,6,true),640);
  assert.equal(fullVolleySize(14,0,1,false),14);
});
