import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { createProjection, depthScale, groundY, projectedPixels, bridgeHalfWidth } from '/tmp/blastline-joint-01a256bd/src/projection.mjs';

const checked = ['/tmp/blastline-joint-01a256bd', '/tmp/blastline-bridge-geometry-01a256bd'];
const implementations = checked.map(root => {
  const src = readFileSync(root + '/src/game.js', 'utf8');
  const code = src.slice(src.indexOf('const bridgePostGeometry ='), src.indexOf('function drawStaticEnvironment'));
  return new Function('sceneProjection', 'depthScale', 'groundY', 'projectedPixels', 'projectedBridgeHalfWidth', `
    const W = sceneProjection.width;
    const depthCurve = y => depthScale(sceneProjection.profile, y);
    const perspectiveY = y => groundY(sceneProjection, y);
    const bridgeHalfWidth = y => projectedBridgeHalfWidth(sceneProjection, y);
    let roadScroll;
    ${code}
    return (target, distance) => { roadScroll = distance; drawBridgeFurniture(target); };
  `);
});
const sizes = [[320,568], [390,844], [844,390], [1365,768], [1920,1080]];
const methods = ['beginPath','closePath','moveTo','lineTo','ellipse','rect','roundRect','fill','stroke','fillRect','arc'];
function canvas(commands) {
  const target = Object.fromEntries(methods.map(name => [name, commands ? (...args) => commands.push([name,...args]) : ()=>{}]));
  target.createRadialGradient = commands ? (...args) => {
    commands.push(['createRadialGradient', ...args]); return {addColorStop: (...args)=>commands.push(['addColorStop', ...args])};
  } : ()=>({ addColorStop(){} });
  if (!commands) return target;
  return new Proxy(target, { set(obj, key, value) {
    commands.push([key, typeof value === 'object' ? 'gradient' : value]); return Reflect.set(obj,key,value);
  } });
}
let cases = 0;
const input = sizes.map(([w,h]) => {
  const p=createProjection(w,h);
  return implementations.map(build=>build(p,depthScale,groundY,projectedPixels,bridgeHalfWidth));
});
for (const pair of input) for (const distance of [0,.12,1.064,5,17.279,60,240.19,7200.15,5e8]) {
  const before=[], after=[];
  pair[0](canvas(before),distance); pair[1](canvas(after),distance);
  assert.deepEqual(after,before);
  cases++;
}
const noRaster = canvas();
function time(variant, samples) {
  const begin=performance.now();
  for (let i=0;i<samples;i++) input[i % input.length][variant](noRaster, i*11.7);
  return performance.now()-begin;
}
time(0,1500);time(1,1500);
console.log(JSON.stringify({cases, trials:[0,1,1,0].map(variant=>({variant,ms:time(variant,8000)}))},null,2));
