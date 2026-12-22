import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareActorShadow, actorShadow, shareActorShadow, drawActorShadow, shadowAlphaBounds } from '../src/actor-shadow.mjs';
import { prepareEnemyIdentities, enemyIdentity, freezeActorSurfaces } from '../src/actor-render.mjs';
import { createImmutableSurfaceStore } from '../src/immutable-surfaces.mjs';

const createCanvas=()=>{
  const canvas={width:80,height:128};
  canvas.getContext=()=>new Proxy({}, {get:(_target,name)=>name==='createRadialGradient'?()=>({addColorStop(){}}):name==='getImageData'?()=>({data:new Uint8ClampedArray(canvas.width*canvas.height*4)}):()=>{}});
  return canvas;
};

test('transparent padding trim preserves every nonzero alpha and a filtering border',()=>{
  const pixels=new Uint8ClampedArray(12*10*4);
  pixels[(3*12+4)*4+3]=1;pixels[(6*12+8)*4+3]=255;
  assert.deepEqual(shadowAlphaBounds(pixels,12,10),{left:2,top:1,width:9,height:8});
  assert.equal(shadowAlphaBounds(new Uint8ClampedArray(12*10*4),12,10),null);
});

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
      const [,sx,sy,sw,sh,dx,dy,dw,dh]=args.length===5?[args[0],0,0,args[0].width,args[0].height,...args.slice(1)]:args;
      assert.ok([sx,sy,sw,sh,dx,dy,dw,dh].every(Number.isFinite));
      assert.ok(sx>=0&&sx+sw<=shadow.width+1e-9&&sw>0);
      assert.ok(dx>=0&&dx+dw<=100+1e-9);
      assert.ok(Math.abs(dy-(200-shadow.anchorY*64/shadow.sourceHeight))<1e-9,'only the ground point anchors the surface');
    }
  }
  const alias={};shareActorShadow(image,alias);
  assert.equal(actorShadow(alias),shadow);
});
