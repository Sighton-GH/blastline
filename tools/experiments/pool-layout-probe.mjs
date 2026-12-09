// Node/V8 layout diagnostic only; never imported by the game. This is not a
// browser timing or acceptance result. Run with node --allow-natives-syntax.
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';

const root=new URL('../../',import.meta.url);
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const source=fs.readFileSync(new URL('src/game.js',root),'utf8');
const original=fs.readFileSync(new URL('tests/fixtures/pool-before-layout.js.txt',root),'utf8');
const current=source.match(/class Pool \{[^]*?\n\}/)[0];
const helper=fs.readFileSync(new URL('tests/runtime-projectiles.test.mjs',root),'utf8')
  .split('\ntest(')[0].replaceAll("'../src/",`'${new URL('src/',root).href}`);
const {runtime}=await import('data:text/javascript;base64,'+Buffer.from(helper+'\nexport {runtime};').toString('base64'));
let hasFastProperties;
try{hasFastProperties=new Function('record','return %HasFastProperties(record)');}
catch{throw Error('This optional Node/V8 diagnostic requires --allow-natives-syntax; production and browser validation never use it');}

const report={scope:'Actual production Pool and fireBurst/drainPlayerVolley under isolated world/FX dependencies; Node/V8 layout only, no browser or performance claim',
  node:process.version,v8:process.versions.v8,gameSha256:sha(source),originalPoolSha256:sha(original),currentPoolSha256:sha(current),cases:[],logicalCases:[]};
for(const [name,pool] of [['original',original],['candidate',current]]){
  const c=runtime(['veteranSlotSet','fireBurst','drainPlayerVolley'],{
    squadLogicalSlots:()=>[{index:0,y:.85,bodies:1,veteran:false}],
  });
  vm.runInContext(pool+'\nthis.makeActualPool=limit=>new Pool(limit);',c);
  // Replace the fixture's spread-based mock with the ACTUAL production Pool.
  // Keeping the mock would mischaracterize the original pooled carrier shape.
  c.pools.bullets=c.makeActualPool(1000);
  for(const multiplicity of [1,8,128,1]){
    c.fireBurst(multiplicity);
    const bullet=c.run.bullets[0];
    report.cases.push({name,multiplicity,fastProperties:hasFastProperties(bullet),
      keys:Object.keys(bullet).length,created:c.pools.bullets.created});
    for(const record of c.run.bullets)c.pools.bullets.release(record);
    c.run.bullets=[];
  }
}
// Inspect the real normalized scratch and first-survivor records too. The
// supplied contact list isolates record layout from geometry; the production
// firing, Pool, logical resolver and packing helpers still execute unchanged.
for(const multiplicity of [8,128]){
  const enemy={id:47,type:'grunt',x:0,y:.5,hp:1e6,shield:0,dead:false,damageEligible:true};
  const c=runtime(['veteranSlotSet','fireBurst','drainPlayerVolley','collidePlayerBullets'],{
    squadLogicalSlots:()=>[{index:0,y:.85,bodies:1,veteran:false}],
    collectProjectileHits:()=>[{enemy,t:.5}],
  });
  vm.runInContext(current+'\nthis.makeActualPool=limit=>new Pool(limit);',c);
  c.pools.bullets=c.makeActualPool(1000);
  Object.assign(c.run.player,{troops:1,veterans:0,projectiles:1,pierce:24,criticalChance:.5});
  c.run.enemies=[enemy];c.fireBurst(multiplicity);
  const observations=[];
  const reset=c.resetLogicalRound,pack=c.packLogicalSurvivors;
  c.resetLogicalRound=(packet,index,result)=>{
    const before={fast:hasFastProperties(result),keys:Object.keys(result).length};
    const value=reset(packet,index,result);
    if(index===0||index===multiplicity-1)observations.push({stage:'reset',index,before,after:{fast:hasFastProperties(result),keys:Object.keys(result).length}});
    return value;
  };
  c.packLogicalSurvivors=(target,logical,criticals)=>{
    observations.push({stage:'pack',targetFast:hasFastProperties(target),sourceFast:hasFastProperties(logical),sourceKeys:Object.keys(logical).length,count:criticals.length});
    return pack(target,logical,criticals);
  };
  c.collidePlayerBullets();
  report.logicalCases.push({multiplicity,observations});
}
process.stdout.write(JSON.stringify(report,null,2)+'\n');
