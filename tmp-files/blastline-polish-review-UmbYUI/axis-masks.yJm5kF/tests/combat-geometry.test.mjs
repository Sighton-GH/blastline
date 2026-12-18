import test from 'node:test';
import assert from 'node:assert/strict';
import { createEnemyBuckets, indexEnemy, segmentCircleTime, findAimTarget, collectProjectileHits, bossCrossingTime, fullVolleySize } from '../src/combat-geometry.mjs';

const count = 32;
const enemy = (id, x, y, extra = {}) => ({ id, x, y, scale: 1, ...extra });
const index = (entries, columns=12, depthCount=count) => {
  const buckets = createEnemyBuckets(depthCount, columns);
  for (const e of entries) indexEnemy(buckets, depthCount, e);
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

test('indexed aim matches brute force across columns and ignores allies and dead targets', () => {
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

test('2D collision buckets match exhaustive moving-target sweeps',()=>{
  let seed=4091;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
  const entries=Array.from({length:220},(_,id)=>{
    const lane=id%3,x=[-.58,0,.58][lane]+(random()-.5)*.47,y=random();
    return enemy(id,x,y,{previousX:x+(random()-.5)*.018,previousY:y-(random()*.004),scale:1+random(),dead:id%19===0,charmed:id%23===0});
  });
  const grids=[8,16,32].flatMap(depthCount=>[12,24,48].map(columns=>({buckets:index(entries,columns,depthCount),depthCount})));
  const padding=Math.max(...entries.map(e=>.038*e.scale+Math.max(Math.abs(e.x-e.previousX),Math.abs(e.y-e.previousY))));
  for(let i=0;i<2000;i++){
    const shot={previousX:random()*1.8-.9,previousY:random()*1.1,x:random()*1.8-.9,y:random()*1.1,lastHitId:-1,radius:i%2?.004:.010};
    const expected=entries.filter(e=>!e.dead&&!e.charmed&&e.y>=.04).map(e=>({id:e.id,t:segmentCircleTime(
      shot.previousX-e.previousX,shot.previousY-e.previousY,shot.x-e.x,shot.y-e.y,.038*e.scale+shot.radius)}))
      .filter(hit=>hit.t!==Infinity).sort((a,b)=>a.t-b.t||a.id-b.id).map(hit=>hit.id);
    for(const {buckets,depthCount} of grids){
      const actual=collectProjectileHits(buckets,depthCount,shot,.04,padding,[]).map(hit=>hit.enemy.id);
      assert.deepEqual(actual,expected);
    }
  }
});

test('grid indexes actual position across column and road boundaries with reusable ordered contacts',()=>{
  const entries=[
    enemy(1,-1.2,.4,{lane:2,previousX:-1.1,previousY:.42}),
    enemy(2,1.2,.6,{lane:0,previousX:1.1,previousY:.62}),
    enemy(3,.0001,.5,{lane:0,previousX:-.0001,previousY:.5}),
    enemy(4,.0917,.5,{lane:0,previousX:.0916,previousY:.5}),
  ];
  const buckets=index(entries);
  assert.equal(findAimTarget(buckets,count,{x:-1.2,y:.6},.04)?.id,1);
  assert.equal(findAimTarget(buckets,count,{x:1.2,y:.8},.04)?.id,2);
  const scratch=[];
  const shot={previousX:-1.4,previousY:.5,x:1.4,y:.5,lastHitId:-1,radius:.01};
  const first=collectProjectileHits(buckets,count,shot,.04,.15,scratch);
  assert.deepEqual(first.map(hit=>hit.enemy.id),[3,4]);
  const records=scratch.records.slice();
  for(let i=0;i<10;i++){
    const next=collectProjectileHits(buckets,count,{...shot,previousX:1.4,x:-1.4},.04,.15,scratch);
    assert.deepEqual(next.map(hit=>hit.enemy.id),[4,3]);
    assert.equal(scratch.records.length,2,'scratch contacts have a bounded high water mark');
    assert.equal(scratch.records[0],records[0]);
    assert.equal(scratch.records[1],records[1]);
  }
  assert.equal(collectProjectileHits(buckets,count,{...shot,hitIds:[3,4]},.04,.15,scratch).length,0);
});
