import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { vehicleArtDefinition, vehicleArtLayout, vehicleWeaponGeometry } from '../src/vehicle-art.mjs';
import { enemyHull } from '../src/enemy-hit-geometry.mjs';
import { enemyMuzzleAnchor, spriteMuzzle } from '../src/projectiles.mjs';
import { createProjection, projectGround } from '../src/projection.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const production = source.slice(source.indexOf('function drawVehicle('), source.indexOf('\nfunction drawVehicleFallback('));
function renderer(loaded = true) {
  const images = [], paths = [], alpha = [];
  const ellipses = [];
  const ctx = { globalAlpha: .72, beginPath() {}, fill() {},
    ellipse(x, y, radiusX, radiusY) { ellipses.push({ x, y, radiusX, radiusY }); }, arc() {},
    moveTo(x,y) { this.from = {x,y}; }, lineTo(x,y) { this.to = {x,y}; },
    stroke() { paths.push({from:this.from,to:this.to,width:this.lineWidth}); },
    drawImage(image,...rect) { images.push({image,rect}); alpha.push(this.globalAlpha); } };
  const image = {width:512,height:433}, wreck = {width:512,height:433,wreck:true};
  const tables = loaded ? {enemyTechnical:image,enemyTransport:image} : {};
  const wrecks = new WeakMap([[image,wreck]]);
  let fallback = 0;
  const dependencies = { ctx, vehicleArtDefinition, vehicleArtLayout, vehicleWeaponGeometry,
    litAssets:tables,runtimeAssets:tables,litMicroLodAssets:tables,microLodAssets:tables,litLodAssets:tables,lodAssets:tables,
    vehicleArtScratch:{},vehicleWeaponScratch:{},vehicleWreckSprites:wrecks,
    clamp:(v,lo,hi)=>Math.min(hi,Math.max(lo,v)),simulationTime:1,
    actorMask:(_,name)=>({width:512,height:433,mask:name}),drawVehicleFallback:()=>fallback++ };
  const draw = new Function(...Object.keys(dependencies), `${production};return drawVehicle;`)(...Object.values(dependencies));
  return {draw,ctx,images,paths,alpha,image,wreck,ellipses,fallback:()=>fallback};
}

test('vehicle art uses uniform scale and the established body/tire footprint at every LOD', () => {
  for (const type of ['technical','transport']) for (const height of [8,24,64,150,260]) for (const [iw,ih] of [[512,433],[177,150],[76,64]]) {
    const rect = vehicleArtLayout(type,500,600,height,iw,ih), hull = enemyHull(type);
    assert.ok(Math.abs(rect.width/rect.height - iw/ih)<1e-12,'uniform source aspect');
    assert.ok(Math.abs(rect.top - (600+(hull.y-hull.radiusY)*height))<1e-10,'same solid roof plane');
    assert.ok(Math.abs(rect.bottom - (600+(type==='transport'?.06:.048)*height))<1e-10,'same lower tire allowance');
    const oldTireHalf = height*(type==='transport'?.62:.5)*.53;
    assert.ok(rect.left >= 500-oldTireHalf-1e-9 && rect.right <= 500+oldTireHalf+1e-9,'no expanded opaque footprint');
    assert.ok(rect.left <= 500-hull.radiusX*height+height*.015 && rect.right >= 500+hull.radiusX*height-height*.015,'visible sides agree with existing collider');
  }
});

test('actual rendered barrels terminate at the unchanged gameplay muzzle through bob and conversion', () => {
  for (const [width,height] of [[320,568],[390,844],[1365,768],[844,390]]) {
    const projection=createProjection(width,height);
    for(const type of ['technical','transport'])for(const charmed of [false,true])for(const clock of [0,.125,.7]) {
      const h=110, screen=projectGround(projection,.2,.8), bob=Math.sin(clock*8+.3)*h*.006;
      const anchor=enemyMuzzleAnchor(type,0,charmed), muzzle=spriteMuzzle(projection,.2,.8,h,anchor.x,anchor.y,{bob});
      const runtime=renderer();runtime.draw({type,charmed,hp:10,maxHp:10,bob:.3},screen,screen.y+bob,h,clock);
      if(type==='technical'||charmed) assert.ok(runtime.paths.some(path=>Math.abs(path.to.x-muzzle.screenX)<1e-9&&Math.abs(path.to.y-muzzle.screenY)<1e-9));
      else assert.equal(runtime.paths.length,0,'ordinary transport has no invented damaging weapon');
      assert.equal(runtime.ctx.globalAlpha,.72,'renderer restores horizon alpha');
    }
  }
});

test('actual vehicle draw preserves wreck fade and confines live status overlays to cached sprite masks', () => {
  const runtime=renderer(), screen={x:120,y:400};
  runtime.draw({type:'technical',hp:1,maxHp:10,bob:0,dead:true,deathLife:.14},screen,400,100,.5);
  assert.equal(runtime.images.length,1);assert.equal(runtime.images[0].image,runtime.wreck);
  assert.equal(runtime.alpha[0],.36);assert.equal(runtime.ctx.globalAlpha,.72);
  const live=renderer();live.draw({type:'transport',hp:5,maxHp:10,bob:0,charmed:true,chillUntil:2,hitFlash:.08},screen,400,100,.5);
  assert.deepEqual(live.images.slice(1).map(row=>row.image.mask),['charm','chill','hit']);
  assert.ok(live.images.every(row=>JSON.stringify(row.rect)===JSON.stringify(live.images[0].rect)));
  assert.equal(live.ctx.globalAlpha,.72);
  const missing=renderer(false);missing.draw({type:'technical',hp:10,maxHp:10,bob:0},screen,400,100,0);
  assert.equal(missing.fallback(),1,'partial asset load keeps the real procedural vehicle');
});


test('loaded vehicle contact shadows vanish with the actor while wreck fade still draws', () => {
  const screen={x:120,y:400};
  const contact=ellipse=>ellipse.x===120&&ellipse.y===402&&ellipse.radiusX===30&&ellipse.radiusY===4.8;
  const live=renderer();
  live.draw({type:'technical',hp:10,maxHp:10,bob:0},screen,400,100,.5);
  assert.ok(live.ellipses.some(contact),'alive loaded vehicle keeps its ground contact');
  const dead=renderer();
  dead.draw({type:'technical',hp:0,maxHp:10,bob:0,dead:true,deathLife:.14},screen,400,100,.5);
  assert.equal(dead.images[0].image,dead.wreck);
  assert.equal(dead.alpha[0],.36,'wreck fade still draws at half remaining collapse life');
  assert.ok(!dead.ellipses.some(contact),'dead wreck does not leave a live contact shadow behind');
  assert.equal(dead.ctx.globalAlpha,.72);
});

const provenance = JSON.parse(fs.readFileSync(new URL('../assets/source/blastline/recovery-2026-12-07/vehicles/provenance.json',import.meta.url),'utf8'));

test('generated vehicle runtime assets retain exact provenance, alpha, and the production size budget', () => {
  for(const record of provenance.assets) {
    const bytes=fs.readFileSync(new URL(`../${record.runtime}`,import.meta.url));
    assert.ok(bytes.length<500_000);assert.equal(bytes.length,record.runtimeBytes);
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),record.runtimeSha256);
    assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WEBP');
    assert.equal(bytes.toString('ascii',12,16),'VP8X');assert.ok(bytes[20]&0x10,'WebP alpha flag');
    assert.equal(record.contentEdits,'none; only downscale and WebP encoding');
  }
});

for (const record of provenance.assets) {
  test(`${record.kind} original master matches its recorded checksum`, context => {
    const source = new URL(`../${record.master}`, import.meta.url);
    if (!fs.existsSync(source)) {
      context.skip('Original master PNG has not been recovered');
      return;
    }
    const master = fs.readFileSync(source);
    assert.equal(crypto.createHash('sha256').update(master).digest('hex'), record.masterSha256);
  });
}
