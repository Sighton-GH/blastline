import fs from 'node:fs';
import http from 'node:http';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium } from '/tmp/blastline-resumed/node_modules/playwright/index.mjs';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from '/tmp/blastline-resumed/tools/validation-snapshot.mjs';
import { installFrameProbe, measureFrames } from '/tmp/blastline-resumed/tools/browser-metrics.mjs';

const roots = { A: '/tmp/blastline-arc-control', B:'/tmp/blastline-arc-batch' };
const report = { revisions:{}, errors:[], trials:[], scope:'4x synthetic repeated extreme-elemental workload, short A/B/B/A diagnostic', complete:false };
const snapshots = new Map();
for (const [id, cwd] of Object.entries(roots)) {
  const git = (...args) => execFileSync('git', args, {cwd,encoding:'utf8'}).trim();
  const snapshot = captureRuntimeSnapshot(cwd);
  assert.ok(snapshotMatchesGitTree(snapshot, git('ls-tree','-r','HEAD')));
  report.revisions[id] = {commit:git('rev-parse','HEAD'),snapshot:snapshot.sha256};
  snapshots.set(id,snapshot);
}
const mime = { '.js':'text/javascript', '.mjs':'text/javascript', '.html':'text/html', '.css':'text/css', '.png':'image/png', '.webp':'image/webp' };
const server = http.createServer((req,res) => {
  const [variant,...parts] = new URL(req.url,'http://local').pathname.slice(1).split('/');
  const file = parts.join('/') || 'index.html';
  const bytes = snapshots.get(variant)?.read(file);
  res.writeHead(bytes ? 200 : 404, {'Content-Type':mime[file.slice(file.lastIndexOf('.'))] ?? 'application/octet-stream'}).end(bytes);
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const save = () => fs.writeFileSync('/tmp/blastline-arc-batch-replay.json',JSON.stringify(report,null,2));
save();
try {
  for (const id of ['A','B','B','A']) {
    const browser = await chromium.launchServer();
    let stopwatch;
    const phase = label => { report.lastPhase = [id,label]; save(); console.log(id,label); };
    try {
      await Promise.race([(async () => {
      phase('launch');
      const connection = await chromium.connect(browser.wsEndpoint());
      report.browser = connection.version();
      const context = await connection.newContext({viewport:{width:1365,height:768}});
      const page = await context.newPage();
      page.on('pageerror', e => report.errors.push([id,e.message]));
      const throttler = await context.newCDPSession(page);
      await installFrameProbe(page);
      page.setDefaultTimeout(12000);
      phase('navigate');
      await page.goto('http://127.0.0.1:'+server.address().port+'/'+id+'/?qa=1');
      await page.waitForFunction(() => __blastlineTest.getState().assetsReady === 'true');
      phase('ready');
      await page.evaluate(async id => {
        const core = await import('/'+id+'/src/core.mjs');
        __blastlineTest.stressScene();
        __blastlineTest.setBuild({fireRate:core.MAX_FIRE_RATE,projectiles:core.MAX_PROJECTILES,bulletSpeed:core.MAX_BULLET_SPEED,pierce:core.MAX_PIERCE,ricochet:3,shock:3,frost:3});
        __blastlineTest.setVeterans(60);
        __blastlineTest.setFrenzy(16);
        window.arcCounts=[];
        const sample=()=>{if(window.arcCounts.length<2000)window.arcCounts.push(__blastlineTest.arcFlashCount());requestAnimationFrame(sample);};
        requestAnimationFrame(sample);
      },id);
      phase('setup');
      await page.waitForTimeout(1000);
      await throttler.send('Emulation.setCPUThrottlingRate',{rate:4});
      phase('measure');
      const frames = await measureFrames(page,8000);
      const arcs = await page.evaluate(() => window.arcCounts);
      report.trials.push({id,frames,arcs});
      save();
      console.log(id,frames.rendered.p95,frames.rendered.over50,Math.max(...arcs));
      })(), new Promise((_,reject) => { stopwatch=setTimeout(() => reject(new Error('Diagnostic trial timed out')),34_000); })]);
    } catch (error) {
      report.errors.push([id,report.lastPhase,error.message]); save(); console.log(id,error.message);
    } finally { clearTimeout(stopwatch); await browser.kill(); }
  }
  report.complete = report.trials.length === 4 && !report.errors.length;
} finally { save(); server.close(); }
