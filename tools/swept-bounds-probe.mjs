// Pure production geometry probe. This does not launch a browser or time code.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath,pathToFileURL } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const revision=execFileSync('git',['rev-parse',process.env.BLASTLINE_BOUNDS_REVISION||'HEAD'],{cwd:root,encoding:'utf8'}).trim();
const frozen=fs.mkdtempSync(path.join(os.tmpdir(),'blastline-bounds-'));
const output=process.env.BLASTLINE_BOUNDS_OUTPUT||path.join(root,'docs/recovery/2026-12-07',`swept-bounds-${revision.slice(0,12)}.json`);
let report;
try{
  const archive=execFileSync('git',['archive','--format=tar',revision,'src'],{cwd:root,maxBuffer:8*1024*1024});
  execFileSync('tar',['-x','-C',frozen],{input:archive});
  const load=relative=>import(pathToFileURL(path.join(frozen,'src',relative)).href);
  const [{createProjection},{prepareEnemyHitGeometry,prepareProjectileSweep},geometry,visibility]=await Promise.all([
    load('projection.mjs'),load('enemy-hit-geometry.mjs'),load('combat-geometry.mjs'),load('enemy-visibility.mjs'),
  ]);
  const fixturePath=path.join(root,'tests/fixtures/swept-boundary-cases.json');
  const fixtures=JSON.parse(fs.readFileSync(fixturePath,'utf8')).cases;
  report={revision,scope:'Exact archived production geometry; fixed visible-body boundary fixtures. No browser, frame pacing or natural-play claim.',
    fixtureSha256:crypto.createHash('sha256').update(fs.readFileSync(fixturePath)).digest('hex'),
    moduleSha256:Object.fromEntries(['projection.mjs','enemy-hit-geometry.mjs','combat-geometry.mjs','enemy-visibility.mjs','projectiles.mjs','core.mjs'].map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(path.join(frozen,'src',file))).digest('hex')])),cases:[]};
  for(const fixture of fixtures){
    const {width,height}=fixture,p=createProjection(width,height),enemy={...fixture.enemy,damageEligible:true};
    enemy.hitGeometry=prepareEnemyHitGeometry(p,enemy,Math.min(122,height*.17,width*.28),fixture.clock,fixture.previousClock);
    const sweep=prepareProjectileSweep(p,fixture.bullet),grid=geometry.createEnemyBuckets(32);
    geometry.indexEnemy(grid,32,enemy);
    const narrowTime=geometry.projectedEnemyHitTime(sweep,enemy.hitGeometry);
    const indexed=geometry.collectProjectileHits(grid,32,fixture.bullet,.04,0,[],sweep).map(hit=>({id:hit.enemy.id,time:hit.t}));
    const exposure=visibility.measureEnemyVisibility(p,enemy.hitGeometry.current,1,[{left:0,right:width,top:0,bottom:140}]);
    report.cases.push({width,height,enemy:fixture.enemy,bullet:fixture.bullet,geometry:enemy.hitGeometry,sweep,
      exposure,narrowTime,indexed,pass:exposure.damageEligible&&narrowTime===0&&indexed.length===1&&indexed[0].time===narrowTime});
  }
  report.pass=report.cases.every(entry=>entry.pass);
  fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
}finally{fs.rmSync(frozen,{recursive:true,force:true});}
console.log(JSON.stringify({output,revision,pass:report.pass,cases:report.cases.map(({width,height,narrowTime,indexed,pass})=>({width,height,narrowTime,indexed,pass}))},null,2));
if(!report.pass)process.exitCode=1;
