import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { drawBlueSoldier } from '../src/production-render.mjs';
import { SQUAD_MUZZLE_ANCHORS, spriteMuzzle } from '../src/projectiles.mjs';
import { createProjection, projectGround } from '../src/projection.mjs';
const frozen = fs.readFileSync(new URL('./fixtures/fallback-front-before.js.txt', import.meta.url), 'utf8');
const { drawBlueSoldier: before } = await import('data:text/javascript;base64,' + Buffer.from(frozen).toString('base64'));

function canvas() {
  let m=[1,0,0,1,0,0];const stack=[],marks=[];
  const project=(x,y)=>({x:m[0]*x+m[2]*y+m[4],y:m[1]*x+m[3]*y+m[5]});
  const noop=()=>{};
  const ctx={globalAlpha:1,marks,
    save(){stack.push({m:m.slice(),fill:this.fillStyle,alpha:this.globalAlpha});},
    restore(){const p=stack.pop();m=p.m;this.fillStyle=p.fill;this.globalAlpha=p.alpha;},
    translate(x,y){m[4]+=m[0]*x+m[2]*y;m[5]+=m[1]*x+m[3]*y;},
    rotate(a){const c=Math.cos(a),s=Math.sin(a),old=m.slice();m[0]=old[0]*c+old[2]*s;m[1]=old[1]*c+old[3]*s;m[2]=old[2]*c-old[0]*s;m[3]=old[3]*c-old[1]*s;},
    ellipse(x,y,rx,ry){marks.push({kind:'ellipse',color:this.fillStyle,point:project(x,y),rx,ry});},
    roundRect(x,y,w,h){marks.push({kind:'rectangle',color:this.fillStyle,point:project(x+w/2,y),w,h});},
    createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),
    beginPath:noop,closePath:noop,moveTo:noop,lineTo:noop,quadraticCurveTo:noop,arc:noop,fill:noop,stroke:noop,fillRect:noop,
  };return ctx;
}
const source=fs.readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
const actual=source.match(/function squadMuzzle\([^]*?\n}/)?.[0];
assert.ok(actual);
function fixture(width,height,frame,lean,veteran){
  const sceneProjection=createProjection(width,height),slot={y:.955,phase:frame*.3};
  const run={waveTime:.2,bossTime:.4,player:{_visualLean:lean}};
  const context={sceneProjection,run,SQUAD_MUZZLE_ANCHORS,spriteMuzzle,Math,
    soldierHeightAt:()=>100,squadSlotWorldX:()=>.2,squadAnimationFrame:()=>frame};
  vm.createContext(context);vm.runInContext(actual,context);
  const h=veteran?138:100,screen=projectGround(sceneProjection,.2,slot.y);
  const pose={anchor:SQUAD_MUZZLE_ANCHORS[frame],barrels:veteran?2:1,equipment:false,
    bob:Math.sin((run.waveTime+run.bossTime)*10.5+slot.phase)*h*.016+h*.012};
  return{context,slot,h,screen,pose,time:run.waveTime+run.bossTime};
}

test('the frozen original fallback reproduces a large face and a detached ordinary muzzle',()=>{
  const f=fixture(390,844,0,0,false),ctx=canvas();
  before(ctx,f.screen,f.h,f.time,f.slot.phase,true,0,false,null);
  assert.equal(ctx.marks.filter(m=>m.kind==='ellipse'&&m.color==='#bd7c57').length,1);
  const rifle=ctx.marks.find(m=>m.kind==='rectangle'&&m.color==='#0d171c');
  const shot=f.context.squadMuzzle(f.slot,false,0);
  assert.ok(Math.hypot(rifle.point.x-shot.screenX,rifle.point.y-shot.screenY)>20);
});

test('actual fallback bores share gameplay muzzle geometry through every frame, role, lean and viewport',()=>{
  for(const [width,height]of[[390,844],[1365,768]])for(const frame of[0,1,2,3])for(const lean of[-.06,0,.06])for(const veteran of[false,true]){
    const f=fixture(width,height,frame,lean,veteran),ctx=canvas();
    drawBlueSoldier(ctx,f.screen,f.h,f.time,f.slot.phase,true,lean,false,f.pose);
    assert.equal(ctx.marks.filter(m=>m.kind==='ellipse'&&m.color==='#bd7c57').length,0);
    const bores=ctx.marks.filter(m=>m.kind==='ellipse'&&m.color==='#07141d');
    const barrels=veteran?[-1,1]:[0];assert.equal(bores.length,barrels.length);
    for(const[index,barrel]of barrels.entries()){
      const shot=f.context.squadMuzzle(f.slot,veteran,barrel);
      assert.ok(Math.hypot(bores[index].point.x-shot.screenX,bores[index].point.y-shot.screenY)<1e-8);
    }
  }
});

test('cached veteran equipment suppresses the legacy central rifle and its internal bores',()=>{
  for(const frame of[0,1,2,3])for(const lean of[-.06,0,.06]){
    const f=fixture(390,844,frame,lean,true),ctx=canvas();
    drawBlueSoldier(ctx,f.screen,f.h,f.time,f.slot.phase,true,lean,false,{...f.pose,equipment:true});
    assert.equal(ctx.marks.filter(m=>m.kind==='rectangle'&&m.color==='#0d171c').length,0);
    assert.equal(ctx.marks.filter(m=>m.kind==='ellipse'&&m.color==='#07141d').length,0);
  }
});

test('standalone no-pose fallback retains one visible legacy rifle',()=>{
  const f=fixture(390,844,0,0,false),ctx=canvas();
  drawBlueSoldier(ctx,f.screen,f.h,f.time,f.slot.phase,true,0,false,null);
  assert.equal(ctx.marks.filter(m=>m.kind==='rectangle'&&m.color==='#0d171c').length,1);
});
