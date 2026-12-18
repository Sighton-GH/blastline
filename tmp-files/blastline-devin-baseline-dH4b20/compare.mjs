import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'file:///tmp/blastline-joint-01a256bd/node_modules/playwright/index.mjs';
import { installFrameProbe, measureFrames } from 'file:///tmp/blastline-joint-01a256bd/tools/browser-metrics.mjs';
import { captureRuntimeSnapshot } from 'file:///tmp/blastline-joint-01a256bd/tools/validation-snapshot.mjs';
import { makeLegalAdvancedBuild } from 'file:///tmp/blastline-joint-01a256bd/tools/legal-build-fixture.mjs';
import * as core from 'file:///tmp/blastline-joint-01a256bd/src/core.mjs';

const root = '/media/bryan/OptiData1/VS Code/Personal Projects/blastline';
const prior = '/tmp/blastline-joint-01a256bd';
const mode = process.argv[2] || 'all';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png' };
const paths = ['index.html', 'styles.css', 'src', 'assets/blastline', 'assets/favicon.svg', 'assets/portrait.webp'];
const snapshots = {
  baseline: captureRuntimeSnapshot(prior, paths),
  candidate: captureRuntimeSnapshot(root, paths),
};
const report = { mode, snapshots: Object.fromEntries(Object.entries(snapshots).map(([key, snapshot]) => [key, snapshot.sha256])), errors: [], trials: [] };
const server = http.createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  const bytes = snapshots[new URL(req.url, 'http://localhost').searchParams.get('variant') || 'baseline'].read(name);
  res.writeHead(bytes ? 200 : 404, { 'Content-Type': types[path.extname(name)] || 'application/octet-stream' }).end(bytes);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
report.browser = browser.version();
const trials = mode === 'legal' ? [['legal', 'baseline'], ['legal', 'candidate'], ['legal', 'candidate'], ['legal', 'baseline']]
  : [['ordinary', 'baseline'], ['ordinary', 'candidate'], ['legal', 'candidate'], ['legal', 'baseline']];
const legal = makeLegalAdvancedBuild(core);
try {
  for (const [kind, variant] of trials) {
    const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
    try {
      const page = await context.newPage();
      page.on('pageerror', error => report.errors.push(`${variant}/${kind}: ${error.message}`));
      await context.route('**/*', async route => {
        const resource = new URL(route.request().url());
        if (resource.origin !== url) return route.continue();
        resource.searchParams.set('variant', variant);
        return route.continue({ url: resource.href });
      });
      await installFrameProbe(page);
      await page.goto(`${url}/?qa=1`);
      await page.locator('#playBtn').click();
      const ready = await page.evaluate(({ kind, legal }) => {
        const q = __blastlineTest;
        q.stressScene();
        if (kind === 'legal') {
          q.setBuild({ ...legal.player, formationDensity: 4, protectedFor: 1_000_000 });
          q.setUpgradeTiers(legal.upgradeTiers);
          q.setFrenzy(20);
        }
        const { visibleSquad, activeEnemies, boss, bullets } = q.getState();
        return { visibleSquad, activeEnemies, phase: boss?.phase, bullets };
      }, { kind, legal });
      assert.ok(ready.visibleSquad >= 60 && ready.activeEnemies >= 180 && ready.phase === 3);
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.waitForTimeout(1000);
      const timing = await measureFrames(page, 6000);
      report.trials.push({ kind, variant, ready, timing });
      console.log(JSON.stringify({ kind, variant, p50: timing.rendered.p50, p95: timing.rendered.p95, over50: timing.rendered.over50, drawnPerRaf: timing.renderedPerRaf, entities: timing.entities, simulation: timing.simulation }));
    } finally {
      await context.close();
    }
  }
  assert.deepEqual(report.errors, []);
} finally {
  fs.writeFileSync(new URL(`./comparison-${mode}.json`, import.meta.url), JSON.stringify(report, null, 2));
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
