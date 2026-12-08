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
  node:process.version,v8:process.versions.v8,gameSha256:sha(source),originalPoolSha256:sha(original),currentPoolSha256:sha(current),cases:[]};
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
process.stdout.write(JSON.stringify(report,null,2)+'\n');
