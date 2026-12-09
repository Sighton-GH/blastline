// Explicit mechanics fixtures in the unchanged production browser runtime.
// Setup uses QA controls; pause, resume, retry and armory actions use real DOM
// controls. This is not natural-play, balance or frame-pacing acceptance.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';

const ROOT = path.resolve(process.env.BLASTLINE_ROOT || fileURLToPath(new URL('..', import.meta.url)));
const arg = (name, fallback) => { const at = process.argv.indexOf(name); return at < 0 ? fallback : process.argv[at + 1]; };
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
const snapshot = captureRuntimeSnapshot(ROOT);
const matchesGitTree = snapshotMatchesGitTree(snapshot, execFileSync('git', ['ls-tree', '-r', revision], { cwd: ROOT, encoding: 'utf8' }));
const output = path.resolve(arg('--output', path.join(ROOT, 'docs/recovery/2026-12-07', `mechanics-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`)));
if (fs.existsSync(output)) throw new Error(`Refusing to replace existing evidence: ${output}`);
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'runtime-manifest.json'), JSON.stringify(snapshot.manifest, null, 2) + '\n');
const report = { revision, harnessHash: crypto.createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex'),
  scope: 'Actual Chromium production update and DOM actions, explicit deterministic mechanic fixtures; no natural-play, balance, subjective-quality or performance claim',
  runtimeSnapshot: { sha256: snapshot.sha256, capturedAt: snapshot.capturedAt, matchesGitTree }, checks: [], errors: [], captures: [] };
const viewports = [
  ['portrait', { width: 390, height: 844 }],
  ['landscape', { width: 1365, height: 768 }],
  ['compact', { width: 844, height: 390 }],
];
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const server = http.createServer((request, response) => {
  const relative = decodeURIComponent(new URL(request.url, 'http://local').pathname.slice(1) || 'index.html');
  const bytes = snapshot.read(relative);
  if (!bytes) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': mime[path.extname(relative)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
const near = (actual, expected, tolerance = 1e-8) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} must be within ${tolerance} of ${expected}`);
async function capture(page, name) {
  await page.evaluate(() => __blastlineTest.drawAtInterpolation(1));
  const file = `${name}.webp`;
  await page.screenshot({ path: path.join(output, file), type: 'webp', quality: 85 });
  report.captures.push(file);
}
async function check(name, observe, verify) {
  let details;
  try { details = await observe(); verify(details); report.checks.push({ name, pass: true, details }); console.log(`PASS ${name}`); }
  catch (error) { report.checks.push({ name, pass: false, details, error: error.stack }); console.log(`FAIL ${name}: ${error.message}`); }
  fs.writeFileSync(path.join(output, 'progress.json'), JSON.stringify(report, null, 2) + '\n');
}
try {
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  report.browser = browser.version();
  for (const [label, viewport] of viewports) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push({ label, kind: 'pageerror', message: error.message }));
    page.on('console', message => { if (message.type() === 'error') report.errors.push({ label, kind: 'console', message: message.text() }); });
    page.on('requestfailed', request => report.errors.push({ label, kind: 'request', url: request.url(), message: request.failure()?.errorText }));
    page.on('response', response => { if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) report.errors.push({ label, kind: 'http', url: response.url(), status: response.status() }); });
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
    await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
    await page.locator('#playBtn').click();
    await page.evaluate(() => __blastlineTest.freeze(true));

    await check(`${label}:Aimed shells hit inside the warning but spare a squad in the next lane`, async () => {
      const warning = await page.evaluate(() => {
        const q = __blastlineTest;
        q.combatFixture({ player: { x: -.33, targetX: -.33, troops: 8, plates: 0, platesMax: 0, protectedFor: 0 },
          enemies: [{ type: 'technical', lane: 0, x: -.58, y: .55, shotTimer: 0 }] });
        q.advance(1 / 60);
        return q.getState().telegraphs;
      });
      await capture(page, `${label}-aimed-shell-warning`);
      const rows = await page.evaluate(() => {
        const q = __blastlineTest, rows = [];
        for (const [mode, target] of [['dodge', -.22], ['stay', -.49]]) {
          if (mode === 'stay') {
            q.combatFixture({ player: { x: -.33, targetX: -.33, troops: 8, plates: 0, platesMax: 0, protectedFor: 0 },
              enemies: [{ type: 'technical', lane: 0, x: -.58, y: .55, shotTimer: 0 }] });
            q.advance(1 / 60);
          }
          q.setSteeringTarget(target);
          q.advance(.85);
          const shot = q.enemyBulletList().find(bullet => bullet.kind === 'hazard');
          q.advance(3);
          const { state, playerX, troops } = q.getState();
          rows.push({ mode, target, state, playerX, troops, shot });
        }
        return rows;
      });
      return { warning, rows };
    }, ({ warning, rows }) => {
      assert.equal(warning.length, 1);
      assert.equal(warning[0].lane, 0);
      assert.equal(warning[0].kind, 'demolition');
      for (const row of rows) {
        assert.equal(row.state, 'playing');
        near(row.playerX, row.target, 1e-6);
        assert.equal(row.shot?.damage, 1);
      }
      assert.equal(rows[0].troops, 8, 'a real fired shell cannot hit the unmarked lane');
      assert.equal(rows[1].troops, 7, 'the warned lane still takes damage');
    });

    await check(`${label}:Hostile hits, plate blocks, protection and misses show different consequences`, async () => {
      const flight = await page.evaluate(() => {
        const q = __blastlineTest;
        q.combatFixture({ player: { troops: 8 }, hostile: [
          { kind: 'lane', x: -.55, y: .73, vx: .09, vy: .48, radius: .13 },
          { kind: 'hazard', x: 0, y: .68, vx: -.07, vy: .48, radius: .17 },
          { kind: 'reflect', x: .56, y: .74, vy: .5, radius: .06, color: '#ffd56a' },
        ] });
        q.advance(.1);
        return q.projectileAudit().hostile;
      });
      await capture(page, `${label}-hostile-in-flight`);
      const rows = [];
      for (const [kind, x, plates, protectedFor] of [['loss', 0, 0, 0], ['plates', 0, 1, 0], ['protected', 0, 1, 10], ['miss', .28, 0, 0]]) {
        const row = await page.evaluate(({ x, plates, protectedFor }) => {
          const q = __blastlineTest;
          q.combatFixture({ player: { x: 0, targetX: 0, troops: 8, plates, platesMax: plates, protectedFor },
            hostile: [{ x, y: .88, vy: .48, radius: .06, damage: 1 }] });
          q.advance(1 / 60);
          const state = q.getState();
          return { troops: state.troops, plates: state.plates, impacts: q.squadImpactAudit(), shots: q.enemyBulletList() };
        }, { x, plates, protectedFor });
        await capture(page, `${label}-squad-${kind}`);
        const after = await page.evaluate(() => {
          const q = __blastlineTest;
          q.advance(.36);
          return { troops: q.getState().troops, impacts: q.squadImpactAudit().length };
        });
        rows.push({ kind, x, ...row, after });
      }
      return { flight, rows };
    }, ({ flight, rows }) => {
      assert.deepEqual(flight.map(shot => [shot.kind, shot.radius]), [['lane', .13], ['hazard', .17], ['reflect', .06]]);
      assert.ok(flight.every(shot => shot.y > shot.originY && !shot.collisionResolved && !shot.dead));
      for (const { kind, x, troops, plates, impacts, shots, after } of rows) {
        assert.equal(troops, kind === 'loss' ? 7 : 8);
        assert.equal(plates, kind === 'protected' ? 1 : 0);
        assert.equal(shots.length, kind === 'miss' ? 1 : 0);
        assert.equal(impacts.length, kind === 'miss' ? 0 : 1);
        if (impacts.length) {
          assert.equal(impacts[0].kind, kind);
          near(impacts[0].x, x);
          near(impacts[0].y, .885);
          if (kind === 'loss') assert.ok(impacts[0].bodyLift > 0);
        }
        assert.deepEqual(after, { troops, impacts: 0 }, 'one contact cannot damage twice or leave permanent effects');
      }
    });

    await check(`${label}:An ordinary formation is concealed at birth and exposed before damage`, async () => {
      await page.evaluate(() => {
        const q = __blastlineTest;
        q.combatFixture();
        q.spawnFormation('wall', 12);
      });
      const spawn = await page.evaluate(() => __blastlineTest.projectileAudit().enemies);
      await capture(page, `${label}-fog-hidden-formation`);
      const emerged = await page.evaluate(() => {
        const q = __blastlineTest;
        q.advance(7);
        return q.projectileAudit().enemies;
      });
      await capture(page, `${label}-fog-emerged-formation`);
      return { spawn, emerged };
    }, ({ spawn, emerged }) => {
      assert.equal(spawn.length, 12);
      assert.ok(spawn.every(enemy => enemy.alpha === 0 && !enemy.damageEligible && enemy.visibleDrawFrames === 0));
      const reappeared = emerged.filter(enemy => spawn.some(born => born.id === enemy.id) && enemy.damageEligible);
      assert.ok(reappeared.length > 0, 'some of the originally concealed actors entered live combat');
      assert.ok(reappeared.every(enemy => enemy.visible && enemy.alpha > 0 && enemy.visibleAt != null));
    });

    await check(`${label}:The first exposed body can take a hit while the last concealed one cannot`, async () => page.evaluate(() => {
      const q = __blastlineTest;
      const troops = Array.from({ length: 62 }, (_, index) => ({ type: 'grunt', x: 0, y: (index - 5) / 200, hp: 10 }));
      const probes = q.combatFixture({ enemies: troops }).enemies;
      const onset = probes.findIndex(enemy => enemy.visible);
      if (onset <= 0) throw Error('Expected a concealed-to-visible transition');
      const sample = (depth) => {
        const enemies = [{ type: 'grunt', x: 0, y: depth, hp: 10 }];
        const { aim } = q.combatFixture({ enemies }).enemies[0];
        const before = q.combatFixture({ enemies, bullets: [{ ...aim, vx: 0, vy: -.1, power: 3 }] }).enemies[0];
        q.drawAtInterpolation(1);
        const drawn = q.projectileAudit().enemies[0].visibleDrawFrames;
        q.advance(1 / 60);
        return { before, drawn, hp: q.projectileAudit().enemies[0].hp };
      };
      return { hidden: sample(probes[onset - 1].y), revealed: sample(probes[onset].y) };
    }), ({ hidden, revealed }) => {
      assert.equal(hidden.before.visible, false);
      assert.equal(hidden.before.damageEligible, false);
      assert.equal(hidden.drawn, 0);
      assert.equal(hidden.hp, 10);
      assert.equal(revealed.before.visible, true);
      assert.equal(revealed.before.damageEligible, true);
      assert.equal(revealed.drawn, 1);
      assert.equal(revealed.hp, 7);
      assert.equal(revealed.before.fireEligible, false);
      if (label === 'portrait') assert.ok(revealed.before.alpha < 1, 'the squad can hit an enemy still emerging from fog');
    });

    await check(`${label}:Later Heavies and Bulwarks warn, fire from their muzzle, and leave a dodge lane`, async () => page.evaluate(() => {
      const q = __blastlineTest;
      function setup(type, wave) {
        q.combatFixture({ player: { x: 0, targetX: 0, troops: 20, plates: 0, protectedFor: 0 } });
        q.setWave(wave);
        q.spawnEnemyAt(type, 0, .45, true);
        q.advance(1 / 60);
        return q.getState();
      }
      return [['heavy', 7], ['bulwark', 10]].map(([type, wave]) => {
        const early = setup(type, wave - 1);
        const aimed = setup(type, wave);
        q.setPlayerX(.58);
        for (let step = 0; step < 60 && q.getState().enemyBullets === 0; step += 1) q.advance(1 / 60);
        const { hostile: [shot], enemies: [source] } = q.projectileAudit();
        if (!shot) throw Error(`${type} warned but did not fire`);
        q.advance(shot.flightTime + .03);
        const dodged = q.getState().troops;
        setup(type, wave);
        q.advance(shot.flightTime + 1);
        return { type, early, warnings: aimed.telegraphs, shot, muzzle: source.muzzle, dodged, stayed: q.getState().troops };
      });
    }), rows => {
      for (const { type, early, warnings, shot, muzzle, dodged, stayed } of rows) {
        const heavy = type === 'heavy', damage = heavy ? 1 : 2;
        assert.equal(early.telegraphs.length, 0);
        assert.equal(early.enemyBullets, 0);
        assert.equal(warnings.length, 1);
        assert.equal(warnings[0].lane, 1);
        assert.ok(warnings[0].time > (heavy ? .6 : .8));
        assert.equal(shot.kind, heavy ? 'lane' : 'hazard');
        assert.equal(shot.damage, damage);
        assert.equal(shot.targetX, 0, 'aim stayed locked when the squad moved');
        near(shot.originX, muzzle.x);
        near(shot.originY, muzzle.y);
        assert.equal(dodged, 20);
        assert.equal(stayed, 20 - damage);
      }
    });

    await check(`${label}:Frost changes real march speed, lasts 1.6 combat seconds and freezes while paused`, async () => {
      const first = await page.evaluate(() => {
        const q = __blastlineTest, enemy = { x: 0, y: .55, hp: 100, maxHp: 100, speed: .1 };
        const setup = q.combatFixture({ enemies: [enemy] });
        const aim = setup.enemies[0].aim;
        q.combatFixture({ enemies: [enemy], bullets: [{ x: aim.x, y: aim.y, vx: 0, vy: -.1, power: 1, frost: 3 }] });
        q.advance(1 / 60);
        const hitAt = q.ambient(), initial = q.projectileAudit().enemies[0];
        q.advance(.5);
        return { hitAt, initial, afterHalf: q.projectileAudit().enemies[0], status: q.debugEnemies()[0], time: q.ambient() };
      });
      await capture(page, `${label}-frost-active`);
      await page.locator('#pauseBtn').click();
      const paused = await page.evaluate(() => { __blastlineTest.advance(3); return { time: __blastlineTest.ambient(), state: __blastlineTest.getState().state, enemy: __blastlineTest.projectileAudit().enemies[0] }; });
      await page.waitForTimeout(160);
      const stillPaused = await page.evaluate(() => ({ time: __blastlineTest.ambient(), enemy: __blastlineTest.projectileAudit().enemies[0] }));
      await page.locator('#resumeBtn').click();
      const final = await page.evaluate(() => {
        const q = __blastlineTest;
        q.advance(1); const beforeExpiry = { time: q.ambient(), enemy: q.projectileAudit().enemies[0] };
        q.advance(.2); const afterExpiry = { time: q.ambient(), enemy: q.projectileAudit().enemies[0] };
        q.advance(.5); return { beforeExpiry, afterExpiry, normal: { time: q.ambient(), enemy: q.projectileAudit().enemies[0] } };
      });
      await capture(page, `${label}-frost-expired`);
      return { first, paused, stillPaused, final };
    }, ({ first, paused, stillPaused, final }) => {
      assert.equal(first.initial.hp, 99); near(first.status.chillFactor, .67);
      near(first.status.chillUntil - first.hitAt, 1.6, .005);
      near(first.afterHalf.y - first.initial.y, .1 * .67 * .5);
      assert.equal(paused.state, 'paused'); assert.equal(paused.time, first.time); assert.equal(stillPaused.time, first.time);
      near(paused.enemy.y, first.afterHalf.y); near(stillPaused.enemy.y, first.afterHalf.y);
      near(final.beforeExpiry.enemy.y - first.afterHalf.y, .1 * .67);
      near(final.normal.enemy.y - final.afterExpiry.enemy.y, .1 * .5);
    });

    await check(`${label}:Taming converts actual hits, allies fire without marching, and expire at eight combat seconds`, async () => {
      const setup = await page.evaluate(() => {
        const q = __blastlineTest;
        q.combatFixture({ player: { taming: 3 }, enemies: Array.from({ length: 20 }, (_, i) => ({ x: 0, y: .4 + i * .015, hp: 1000, maxHp: 1000, speed: .02 })),
          bullets: [{ x: 0, y: .9, vx: 0, vy: -45, power: 1, taming: 3, hitsLeft: 24 }] });
        q.advance(1 / 60);
        const audit = q.projectileAudit(), charmed = audit.enemies.filter(enemy => enemy.charmed);
        return { time: q.ambient(), charmed, status: q.debugEnemies().filter(enemy => enemy.charmed), hostileHp: audit.enemies.filter(enemy => !enemy.charmed && !enemy.dead).reduce((sum, enemy) => sum + enemy.hp, 0), points: q.getState().skillPoints };
      });
      const fought = await page.evaluate(() => {
        const q = __blastlineTest; q.advance(1.5); const audit = q.projectileAudit();
        return { time: q.ambient(), allies: audit.enemies.filter(enemy => enemy.charmed), allyRounds: audit.bullets.filter(bullet => bullet.kind === 'ally').length,
          hostileHp: audit.enemies.filter(enemy => !enemy.charmed && !enemy.dead).reduce((sum, enemy) => sum + enemy.hp, 0) };
      });
      await capture(page, `${label}-tamed-allies`);
      await page.locator('#pauseBtn').click();
      const paused = await page.evaluate(() => { __blastlineTest.advance(10); return { time: __blastlineTest.ambient(), count: __blastlineTest.charmedCount() }; });
      await page.locator('#resumeBtn').click();
      const end = await page.evaluate(() => {
        const q = __blastlineTest; q.advance(6.4);
        const before = { time: q.ambient(), count: q.charmedCount(), ids: q.projectileAudit().enemies.filter(enemy => enemy.charmed && !enemy.dead).map(enemy => enemy.id) };
        const frames = [];
        for (let i = 0; i < 15 && q.charmedCount() > 0; i++) { q.advance(1 / 60); frames.push({ time: q.ambient(), count: q.charmedCount() }); }
        const collapsed = q.projectileAudit().enemies.filter(enemy => before.ids.includes(enemy.id));
        return { before, frames, collapsed, time: q.ambient(), count: q.charmedCount(), points: q.getState().skillPoints, kills: q.getState().kills };
      });
      await capture(page, `${label}-tamed-collapse-start`);
      end.mid = await page.evaluate(ids => {
        const q = __blastlineTest;
        q.advance(.12);
        return q.projectileAudit().enemies.filter(enemy => ids.includes(enemy.id));
      }, end.before.ids);
      await capture(page, `${label}-tamed-collapse-mid`);
      end.remaining = await page.evaluate(ids => {
        const q = __blastlineTest;
        q.advance(.2);
        return q.projectileAudit().enemies.filter(enemy => ids.includes(enemy.id)).length;
      }, end.before.ids);
      await capture(page, `${label}-tamed-expiry`);
      return { setup, fought, paused, end };
    }, ({ setup, fought, paused, end }) => {
      assert.ok(setup.charmed.length > 0 && setup.charmed.length <= 4, 'seeded real hits must convert within the tier-three ally cap');
      for (const ally of setup.charmed) { const later = fought.allies.find(enemy => enemy.id === ally.id); assert.ok(later); near(later.x, ally.x); near(later.y, ally.y); }
      assert.ok(fought.hostileHp < setup.hostileHp, 'converted allies must deal actual damage');
      assert.equal(paused.time, fought.time); assert.equal(paused.count, setup.charmed.length);
      assert.equal(end.before.count, setup.charmed.length); assert.equal(end.count, 0);
      near(end.time - setup.time, 8, 1 / 60 + 1e-8);
      assert.equal(end.points, setup.points); assert.equal(end.kills, 0, 'expiry is not a second kill reward');
      assert.equal(end.collapsed.length, end.before.ids.length, 'each real ally remains available to render a collapse');
      assert.equal(end.mid.length, end.collapsed.length);
      for (const corpse of end.collapsed) {
        const mid = end.mid.find(enemy => enemy.id === corpse.id);
        assert.ok(corpse.dead && corpse.charmed && corpse.deathLife > .22);
        assert.ok(mid.dead && mid.deathLife > 0 && mid.deathLife < corpse.deathLife);
      }
      assert.equal(end.remaining, 0, 'the collapse returns the spent actors to the pool');
    });

    await check(`${label}:conversion immediately stops hostile breach, blast targeting and aura`, async () => page.evaluate(() => {
      const q = __blastlineTest;
      function collide(seed, enemies, shots) {
        const aims = q.combatFixture({ seed, enemies }).enemies.map(enemy => enemy.aim);
        q.combatFixture({ seed, enemies, player: { plates: 0, platesMax: 0 }, bullets: shots.map((shot, i) => ({
          ...aims[i], vx: 0, vy: -.1, ...shot,
        })) });
        const before = q.getState().troops;
        q.advance(1 / 60);
        return { before, after: q.getState().troops, enemies: q.projectileAudit().enemies };
      }
      const tame = { power: 2, taming: 3 };
      return {
        breach: collide(9, [{ type: 'grunt', x: 0, y: .9, hp: 1000, maxHp: 1000, contact: 8 }], [tame]),
        blast: collide(5, [{ type: 'grunt', x: 0, y: .63, hp: 4 }, { type: 'sapper', x: .2, y: .63, hp: 8, contact: 8 }], [tame, { power: 20 }]),
        aura: collide(5, [{ type: 'warden', x: 0, y: .63, hp: 100 }, { type: 'grunt', x: .2, y: .63, hp: 100 }], [tame, { power: 10 }]),
      };
    }), ({ breach, blast, aura }) => {
      for (const { enemies: [ally] } of [breach, blast, aura]) {
        assert.ok(ally.charmed && !ally.dead);
      }
      assert.equal(breach.after, breach.before);
      assert.equal(blast.enemies[0].hp, 2);
      assert.ok(blast.enemies[1].dead);
      assert.equal(aura.enemies[1].hp, 90);
    });

    await check(`${label}:a living converted ally does not block a completed wave`, async () => {
      const value = await page.evaluate(() => {
        const q = __blastlineTest;
        q.combatFixture({ enemies: [{ x: 0, y: .5, hp: 100, charmed: true, charmedUntil: 8, charmedShot: 100 }] });
        q.setWaveTime(q.getState().waveDuration); const before = { state: q.getState().state, count: q.charmedCount(), time: q.ambient() };
        q.advance(1 / 60); return { before, state: q.getState().state, count: q.charmedCount(), time: q.ambient(), continueEnabled: !document.querySelector('#rewardFooter .armory-continue')?.disabled };
      });
      await capture(page, `${label}-ally-wave-clear`); return value;
    }, value => { assert.equal(value.before.count, 1); assert.equal(value.count, 1); assert.equal(value.state, 'armory'); assert.ok(value.continueEnabled); near(value.time - value.before.time, 1 / 60); });

    await check(`${label}:Warden aura protects only live nearby non-wardens without stacking`, async () => page.evaluate(() => {
      const q = __blastlineTest, rows = [];
      for (const [name, targetType, wardens] of [
        ['none', 'grunt', []], ['near', 'grunt', [{ x: .2 }]], ['outside', 'grunt', [{ x: .4 }]],
        ['two-near', 'grunt', [{ x: .2 }, { x: -.2 }]], ['warden-target', 'warden', [{ x: .2 }]],
        ['elite-aura', 'grunt', [{ x: .2, auraFactor: .5, auraRadiusX: .42, auraRadiusY: .16 }]], ['dead', 'grunt', [{ x: .2, dead: true }]],
      ]) {
        const enemies = [{ type: targetType, x: 0, y: .55, hp: 100, maxHp: 100 }, ...wardens.map(warden => ({ type: 'warden', y: .55, hp: 100, maxHp: 100, ...warden }))];
        const aim = q.combatFixture({ enemies }).enemies[0].aim;
        q.combatFixture({ enemies, bullets: [{ x: aim.x, y: aim.y, vx: 0, vy: -.1, power: 10 }] }); q.advance(1 / 60);
        rows.push({ name, hp: q.projectileAudit().enemies[0].hp });
      }
      return rows;
    }), rows => { for (const row of rows) near(row.hp, ({ none: 90, near: 93.5, outside: 90, 'two-near': 93.5, 'warden-target': 90, 'elite-aura': 95, dead: 90 })[row.name]); });

    await check(`${label}:Swarmer and transport death spawn two and four real children exactly once`, async () => {
      const rows = await page.evaluate(() => {
        const q = __blastlineTest, rows = [];
        for (const type of ['swarmer', 'transport']) {
          const enemies = [{ type, x: 0, y: .55, hp: 1, maxHp: 1 }], aim = q.combatFixture({ enemies }).enemies[0].aim;
          q.combatFixture({ enemies, bullets: [{ x: aim.x, y: aim.y, vx: 0, vy: -.1, power: 10 }] }); q.advance(1 / 60);
          const first = { enemies: q.projectileAudit().enemies, points: q.getState().skillPoints, kills: q.getState().kills, spills: q.spillCount() };
          q.advance(.1); rows.push({ type, first, later: { enemies: q.projectileAudit().enemies, points: q.getState().skillPoints, kills: q.getState().kills, spills: q.spillCount() } });
        }
        return rows;
      });
      await capture(page, `${label}-transport-spill`); return rows;
    }, rows => { for (const row of rows) {
      const expected = row.type === 'swarmer' ? 2 : 4;
      assert.equal(row.first.enemies.filter(enemy => !enemy.dead && enemy.type === 'grunt').length, expected);
      assert.equal(row.later.enemies.filter(enemy => !enemy.dead && enemy.type === 'grunt').length, expected);
      assert.equal(row.first.kills, 1); assert.equal(row.later.kills, 1); assert.equal(row.first.points, row.later.points);
      if (row.type === 'transport') assert.equal(row.later.spills, 4);
      for (const child of row.first.enemies.filter(enemy => !enemy.dead)) assert.ok(child.y >= .55 && child.y <= .57 && Math.abs(child.x) <= .06);
    } });

    await check(`${label}:Saturated enemy pool delivers the four children before wave clear`, async () => page.evaluate(async () => {
      const q = __blastlineTest;
      const { MAX_ACTIVE_ENEMIES } = await import('/src/core.mjs');
      const enemies = [{ type: 'transport', y: .55, hp: 1, maxHp: 1 },
        ...Array.from({ length: MAX_ACTIVE_ENEMIES - 1 }, () => ({ y: .3, dead: true, deathLife: .2 }))];
      const { aim } = q.combatFixture({ enemies }).enemies[0];
      const { enemies: initial } = q.combatFixture({ enemies, bullets: [{ ...aim, vx: 0, vy: -.1, power: 10 }] });
      q.advance(1 / 60);
      const first = q.projectileAudit();
      const waiting = { slots: first.enemies.length, queued: first.pendingDescendants, spills: q.spillCount() };
      q.setWaveTime(q.getState().waveDuration);
      q.advance(1 / 60);
      const waitingPhase = q.getState().state;
      q.advance(.25);
      const delivered = q.projectileAudit();
      return {
        parentId: initial[0].id, waiting, waitingPhase, cap: MAX_ACTIVE_ENEMIES,
        delivered: { queued: delivered.pendingDescendants, spills: q.spillCount(), kills: q.getState().kills,
          state: q.getState().state, active: delivered.enemies.filter(enemy => !enemy.dead) },
      };
    }), ({ parentId, waiting, waitingPhase, cap, delivered }) => {
      assert.deepEqual(waiting, { slots: cap, queued: 4, spills: 0 });
      assert.equal(waitingPhase, 'playing');
      assert.equal(delivered.queued, 0);
      assert.equal(delivered.spills, 4);
      assert.equal(delivered.kills, 1);
      assert.equal(delivered.state, 'playing');
      assert.equal(delivered.active.length, 4);
      assert.equal(new Set(delivered.active.map(enemy => enemy.id)).size, 4);
      assert.ok(delivered.active.every(enemy => enemy.splitParentId === parentId && enemy.hp > 0));
    });

    await check(`${label}:Near-line carrier kill gives all four grunts room to enter combat`, async () => page.evaluate(async () => {
      const q = __blastlineTest;
      const { ENEMY_BREACH_Y } = await import('/src/core.mjs');
      const enemies = [{ type: 'transport', lane: 0, x: -.58, y: ENEMY_BREACH_Y - .005, hp: 1, maxHp: 1 }];
      const { aim } = q.combatFixture({ enemies }).enemies[0];
      const { enemies: initial } = q.combatFixture({
        enemies, bullets: [{ ...aim, vx: 0, vy: -.1, power: 10 }],
        player: { x: 0, targetX: 0, troops: 20, plates: 0, protectedFor: 0 },
      });
      q.advance(1 / 60);
      const sample = () => ({
        troops: q.getState().troops, kills: q.getState().kills,
        children: q.projectileAudit().enemies.filter(enemy => enemy.splitParentId === initial[0].id),
      });
      const birth = sample();
      q.advance(.1);
      return { line: ENEMY_BREACH_Y, birth, after: sample() };
    }), ({ line, birth, after }) => {
      assert.equal(birth.kills, 1);
      for (const sample of [birth, after]) {
        assert.equal(sample.troops, 20);
        assert.equal(sample.children.length, 4);
        assert.ok(sample.children.every(child => !child.dead && child.y < line && child.x < 0));
      }
      assert.ok(after.children.every(child => child.damageEligible));
    });

    await check(`${label}:Reserve clears nearby threats and preserves the converted ally`, async () => page.evaluate(() => {
      const q = __blastlineTest;
      const { enemies: [ally, threat, distant] } = q.combatFixture({
        enemies: [{ y: .65, charmed: true, charmedUntil: 8, charmedShot: .4 }, { y: .65 }, { y: .42 }],
      });
      q.setLives(1);
      const recovery = q.forceRevival();
      const held = q.projectileAudit().enemies;
      q.advance(3.05);
      const after = q.getState();
      return { recovery, held, after, allyId: ally.id, threatId: threat.id, distantId: distant.id };
    }), ({ recovery, held, after, allyId, threatId, distantId }) => {
      assert.equal(recovery.state, 'recovery');
      assert.equal(recovery.lives, 0);
      assert.ok(held.some(enemy => enemy.id === allyId && !enemy.dead && enemy.charmed));
      assert.ok(held.some(enemy => enemy.id === distantId && !enemy.dead));
      assert.ok(!held.some(enemy => enemy.id === threatId));
      assert.equal(after.state, 'playing');
      assert.equal(after.lives, 0);
    });

    for (const type of ['swarmer', 'transport']) {
      await check(`${label}:${type} children killed between paints show their real death sequence`, async () => {
        const initial = await page.evaluate(type => {
          const q = __blastlineTest;
          const enemies = [{ type, y: .55, hp: 1, maxHp: 1 }];
          const { aim } = q.combatFixture({ enemies }).enemies[0];
          const parentShot = { ...aim, vx: 0, vy: -.1, power: 10 };
          q.combatFixture({ enemies, bullets: [parentShot] });
          q.advance(2 / 60);
          const childShots = q.projectileAudit().enemies.filter(enemy => !enemy.dead)
            .map(child => ({ ...child.aim, vx: 0, vy: -.1, power: 10 }));
          q.combatFixture({ enemies, bullets: [parentShot, ...childShots] });
          q.advance(2 / 60);
          const selectChildren = () => q.projectileAudit().enemies.filter(enemy => enemy.splitParentId != null);
          q.drawAtInterpolation(1);
          return { kills: q.getState().kills, children: selectChildren() };
        }, type);
        await capture(page, `${label}-${type}-emergence`);
        const trail = [];
        for (const [stage, seconds] of [['impact', 3 / 60], ['collapse', 5 / 60]]) {
          trail.push(await page.evaluate(seconds => {
            const q = __blastlineTest;
            q.advance(seconds);
            q.drawAtInterpolation(1);
            return q.projectileAudit().enemies.filter(enemy => enemy.splitParentId != null);
          }, seconds));
          await capture(page, `${label}-${type}-${stage}`);
        }
        return { initial, trail };
      }, ({ initial, trail }) => {
        const expected = type === 'swarmer' ? 2 : 4;
        assert.equal(initial.kills, expected + 1);
        for (const [index, children] of [initial.children, ...trail].entries()) {
          assert.equal(children.length, expected);
          assert.ok(children.every(child => child.dead && child.visibleDrawFrames === 0 && child.deathAudit.visibleDrawFrames === 0));
          assert.ok(children.every(child => child.deathPresentation?.stage === ['emergence', 'impact', 'collapse'][index]));
        }
      });
    }

    await check(`${label}:Plating absorbs real damage and regenerates only after twenty active seconds`, async () => {
      const first = await page.evaluate(() => {
        const q = __blastlineTest; q.combatFixture({ player: { troops: 14, plates: 2, platesMax: 2, armor: 2, protectedFor: 0 } });
        q.damageTroops(6); const damaged = q.getState(); q.advance(19.8); return { damaged, before: q.getState(), time: q.ambient() };
      });
      await page.locator('#pauseBtn').click();
      const paused = await page.evaluate(() => { __blastlineTest.advance(25); return { time: __blastlineTest.ambient(), plates: __blastlineTest.getState().plates }; });
      await page.waitForTimeout(160);
      await page.locator('#resumeBtn').click();
      const after = await page.evaluate(() => { __blastlineTest.advance(.25); return { time: __blastlineTest.ambient(), state: __blastlineTest.getState() }; });
      await capture(page, `${label}-plate-regenerated`);
      return { first, paused, after };
    }, ({ first, paused, after }) => {
      assert.equal(first.damaged.troops, 14); assert.equal(first.damaged.plates, 0); assert.equal(first.before.plates, 0);
      assert.equal(paused.time, first.time); assert.equal(paused.plates, 0); assert.equal(after.state.plates, 1); assert.equal(after.state.armor, 1);
      near(after.time, 20.05); assert.equal(after.state.platesMax, 2);
    });

    await check(`${label}:Reserve recovery consumes once, protects, pauses, then ends; Retry and reload restore clean sessions`, async () => {
      const recovered = await page.evaluate(() => {
        const q = __blastlineTest; q.combatFixture({ player: { troops: 14, plates: 0, platesMax: 0, armor: 0, protectedFor: 0, power: 3 },
          enemies: [{ x: 0, y: .6, hp: 100 }, { x: .4, y: .3, hp: 100 }], hostile: [{ x: 0, y: .8, vy: 0, damage: 1 }] });
        q.setLives(1); q.setUpgradeTiers({ damage: 2 }); q.setPoints(500); q.damageTroops(99);
        const first = q.getState(); q.damageTroops(99);
        return { first, protected: q.getState(), time: q.ambient(), audit: q.projectileAudit() };
      });
      await capture(page, `${label}-reserve-recovery`);
      await page.locator('#pauseBtn').click();
      const paused = await page.evaluate(() => { __blastlineTest.advance(4); return { time: __blastlineTest.ambient(), state: __blastlineTest.getState() }; });
      await page.locator('#resumeBtn').click();
      const expired = await page.evaluate(() => {
        const q = __blastlineTest; q.advance(3.05); const returned = q.getState(); q.advance(.4); q.damageTroops(99);
        return { returned, ended: q.getState(), keys: Object.keys(localStorage), profile: JSON.parse(localStorage.getItem('blastline.profile.v1')) };
      });
      await capture(page, `${label}-reserve-game-over`);
      await page.locator('#retryBtn').click();
      const retry = await page.evaluate(() => { __blastlineTest.freeze(true); return __blastlineTest.getState(); });
      await capture(page, `${label}-reserve-retry`);
      await page.reload(); await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
      const reload = await page.evaluate(() => ({ state: __blastlineTest.getState(), profile: JSON.parse(localStorage.getItem('blastline.profile.v1')) }));
      return { recovered, paused, expired, retry, reload };
    }, ({ recovered, paused, expired, retry, reload }) => {
      assert.equal(recovered.first.state, 'recovery'); assert.equal(recovered.first.lives, 0); assert.ok(recovered.first.troops > 0);
      assert.equal(recovered.protected.troops, recovered.first.troops); assert.equal(recovered.protected.power, 3); assert.equal(recovered.protected.upgradeTiers.damage, 2);
      assert.equal(recovered.audit.hostile.filter(bullet => !bullet.dead).length, 0);
      assert.ok(recovered.audit.enemies.every(enemy => enemy.dead || enemy.y <= .52)); assert.equal(paused.time, recovered.time);
      assert.equal(expired.returned.state, 'playing'); assert.equal(expired.returned.lives, 0); assert.equal(expired.ended.state, 'game-over');
      assert.ok(expired.keys.every(key => ['blastline.profile.v1', 'blastline-records-v1', 'blastline.muted.v1'].includes(key)));
      assert.ok(Object.keys(expired.profile).every(key => ['salvage', 'tiers', 'earned', 'best', 'lastSeen', 'runs'].includes(key)));
      assert.equal(retry.state, 'playing'); assert.equal(retry.wave, 1); assert.deepEqual(retry.upgradeTiers, {}); assert.equal(retry.skillPoints, 0);
      assert.equal(reload.state.state, 'home'); assert.equal(reload.state.wave, 1); assert.deepEqual(reload.state.upgradeTiers, {});
      assert.equal(reload.profile.runs, expired.profile.runs); assert.equal(reload.profile.salvage, expired.profile.salvage);
    });

    await check(`${label}:Logistics pays once per clear and once per boss defeat, with no modal repeat`, async () => {
      const wave = await page.evaluate(() => {
        const q = __blastlineTest; q.combatFixture(); q.setUpgradeTiers({ logistics: 3 }); q.setPoints(1000);
        q.setWaveTime(q.getState().waveDuration); q.advance(1 / 60);
        const first = { state: q.getState(), total: q.ecoTotal(), supply: q.ecoUnspent() }; q.advance(5);
        return { first, later: { state: q.getState(), total: q.ecoTotal(), supply: q.ecoUnspent() } };
      });
      await page.locator('#rewardFooter .armory-continue').click();
      const boss = await page.evaluate(async () => {
        const q = __blastlineTest, { getWaveConfig } = await import('/src/core.mjs');
        q.combatFixture(); q.setWave(3); q.setUpgradeTiers({ logistics: 3 }); q.setPoints(1000);
        q.setWaveTime(q.getState().waveDuration); q.advance(1 / 60);
        const entrance = { state: q.getState(), total: q.ecoTotal(), supply: q.ecoUnspent() };
        // Four power crosses the Juggernaut's .35 gate in one actual hit, so
        // the fixture can distinguish the two hit points from clear interest.
        q.setBossY(.75); q.setBossHp(1); q.setPower(4); q.fireNow(1);
        for (let i = 0; i < 60 && q.getState().boss; i++) q.advance(1 / 60);
        const killed = { state: q.getState(), total: q.ecoTotal(), supply: q.ecoUnspent() };
        q.advance(3); const reward = { state: q.getState(), total: q.ecoTotal(), supply: q.ecoUnspent() };
        q.advance(5); return { entrance, killed, reward, later: { state: q.getState(), total: q.ecoTotal(), supply: q.ecoUnspent() }, bossReward: getWaveConfig(3, 'veteran').bossReward };
      });
      await capture(page, `${label}-logistics-boss-reward`);
      return { wave, boss };
    }, ({ wave, boss }) => {
      assert.equal(wave.first.state.state, 'armory'); assert.equal(wave.first.state.skillPoints, 1120); assert.equal(wave.first.total, 120); assert.equal(wave.first.supply, 120);
      assert.equal(wave.later.state.skillPoints, 1120); assert.equal(wave.later.total, 120);
      assert.equal(boss.entrance.state.state, 'boss'); assert.equal(boss.entrance.total, 120); assert.equal(boss.entrance.state.skillPoints, 1120);
      assert.equal(boss.killed.state.boss, null); const bossInterest = Math.floor((1120 + 2) * .12);
      assert.equal(boss.killed.total, 120 + bossInterest); assert.equal(boss.killed.supply, 120 + bossInterest);
      assert.equal(boss.killed.state.skillPoints, 1120 + 2 + bossInterest + boss.bossReward);
      assert.equal(boss.reward.state.state, 'armory'); assert.equal(boss.reward.total, boss.killed.total); assert.equal(boss.later.total, boss.killed.total);
      assert.equal(boss.reward.state.skillPoints, boss.killed.state.skillPoints); assert.equal(boss.later.state.skillPoints, boss.killed.state.skillPoints);
    });
    await context.close();
  }
} catch (error) { report.errors.push({ kind: 'setup', message: error.stack }); }
finally {
  report.runtimeSnapshot.changedFilesAfterCapture = snapshot.changedFiles();
  const expectedChecks = 17 * viewports.length;
  report.pass = matchesGitTree && report.runtimeSnapshot.changedFilesAfterCapture.length === 0
    && report.checks.length === expectedChecks && report.checks.every(check => check.pass) && report.errors.length === 0;
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  await browser?.close(); await new Promise(resolve => server.close(resolve));
  console.log(JSON.stringify({ output, pass: report.pass, passed: report.checks.filter(check => check.pass).length, checks: report.checks.length, errors: report.errors.length }));
}
if (!report.pass) process.exitCode = 1;
