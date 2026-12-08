import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareActorShadow, actorShadow, shareActorShadow, drawActorShadow } from '../src/actor-shadow.mjs';
import { prepareEnemyIdentities, enemyIdentity, freezeActorSurfaces } from '../src/actor-render.mjs';
import { createImmutableSurfaceStore } from '../src/immutable-surfaces.mjs';

const createCanvas=()=>({width:80,height:128,getContext:()=>new Proxy({}, {get:(_target,name)=>name==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})});

test('ground shadow survives immutable replacement and is shared across identical-alpha specialists',async()=>{
  const image=createCanvas(),shadow=prepareActorShadow(image,createCanvas);
  assert.equal(prepareActorShadow(image,()=>{throw new Error('must reuse baked pixels');}),shadow);
  prepareEnemyIdentities(image,createCanvas);
  const swarmer=enemyIdentity(image,'swarmer');
  assert.equal(actorShadow(swarmer),shadow);
  const store=createImmutableSurfaceStore(async source=>({width:source.width,height:source.height,original:source}));
  const originalSurface=shadow.surface;
  const replacement=await freezeActorSurfaces(image,store);store.releaseSources();
  assert.equal(actorShadow(replacement).surface.original,originalSurface);
  assert.equal(actorShadow(enemyIdentity(replacement,'swarmer')),actorShadow(replacement));
  assert.equal(originalSurface.width,1,'released backing canvas cannot erase the live shadow');
  assert.ok(actorShadow(replacement).surface.width>1);
});

test('ground shadow clipping preserves the actor anchor and finite source coordinates',()=>{
  const image=createCanvas(),shadow=prepareActorShadow(image,createCanvas),calls=[];
  const context={drawImage:(...args)=>calls.push(args)};
  assert.equal(drawActorShadow(context,{},10,20,40),false,'missing art retains the caller fallback');
  for(const x of [-10,0,50,90,100,110]) {
    calls.length=0;
    assert.equal(drawActorShadow(context,image,x,200,64,0,100),true);
    for(const args of calls) {
      const [,sx,sy,sw,sh,dx,dy,dw,dh]=args;
      assert.ok([sx,sy,sw,sh,dx,dy,dw,dh].every(Number.isFinite));
      assert.ok(sx>=0&&sx+sw<=shadow.width+1e-9&&sw>0);
      assert.ok(dx>=0&&dx+dw<=100+1e-9);
      assert.equal(dy,200-shadow.anchorY*.5,'only the ground point anchors the surface');
    }
  }
  const alias={};shareActorShadow(image,alias);
  assert.equal(actorShadow(alias),shadow);
});
