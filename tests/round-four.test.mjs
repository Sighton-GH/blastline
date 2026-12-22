import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DOUBLE_GATE, GATE_LIBRARY, TRIPLE_GATE, applyGate, createCleanRun, initialPlayer, multiplierGate, returnBorrowed, thinSquad } from '../src/core.mjs';
import { gateSignLines, gateChoiceView } from '../src/gate-labels.mjs';
import { BOSS_MOVES, STAGGER_SHARE, createWeakSpot, hitWeakSpot, isSpecialTurn, opensAfter, specialStrikes } from '../src/boss-moves.mjs';
import { DAILY_KEY, FEATS, MISSION_PAY, dailyBest, dailyDate, dailyLabel, dailySeed, dealMissions, loadDaily, missionPay, missionStep, missionView, newlyDone, normalizeMissions, recordDaily } from '../src/missions.mjs';
import { SQUAD_LOOKS, buyLook, hasLook, repaint, wornLook } from '../src/squad-looks.mjs';
import { META_TRACKS, defaultProfile, normalizeProfile, recordRunEnd, startingBonuses } from '../src/meta.mjs';
import { parseRunCheckpoint, serializeRunCheckpoint } from '../src/run-save.mjs';
import { cardText, drawScoreCard } from '../src/score-card.mjs';
import { TWIN_OFFSET } from '../src/rifle-pose.mjs';
import { SQUAD_VETERAN_BARREL_OFFSET } from '../src/projectiles.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const storage = () => { const map = new Map(); return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) }; };

test('missions: three different goals, the same for the same seed, and none out of reach', () => {
  for (let seed = 0; seed < 400; seed += 1) for (const step of [0, 1, 2, 3]) {
    const dealt = dealMissions(seed, step);
    assert.equal(new Set(dealt.map(item => item.id)).size, 3);
    assert.deepEqual(dealt, dealMissions(seed, step));
    assert.ok(dealt[0].pay <= dealt[1].pay && dealt.every(item => MISSION_PAY.includes(item.pay)));
    assert.deepEqual(normalizeMissions(JSON.parse(JSON.stringify(dealt))), dealt);
  }
  assert.deepEqual([1, 5, 8, 12, 40].map(missionStep), [0, 1, 2, 3, 3]);
  const kinds = new Set(Array.from({ length: 80 }, (_, seed) => dealMissions(seed, 1)).flat().map(item => item.id));
  assert.equal(kinds.size, 7, 'every kind turns up');
});

test('missions: progress is the real number, each is announced once, and only finished ones pay', () => {
  const run = { ...createCleanRun(3), feats: { gates: 2 }, missions: [{ id: 'kills', target: 150, pay: 40 }, { id: 'gates', target: 3, pay: 40 }, { id: 'bosses', target: 2, pay: 90 }] };
  assert.equal(missionPay(run), 0);
  run.kills = 149; assert.equal(missionView(run.missions[0], run).have, 149);
  run.kills = 900; run.feats.gates = 3;
  assert.deepEqual(missionView(run.missions[0], run), { id: 'kills', text: 'Defeat 150 enemies', pay: 40, have: 150, target: 150, done: true });
  assert.equal(newlyDone(run).length, 2);
  assert.equal(newlyDone(run).length, 0);
  assert.equal(missionPay(run), 80);
  const plain = recordRunEnd(defaultProfile(), { score: 1000, wave: 2 }), paid = recordRunEnd(defaultProfile(), { score: 1000, wave: 2, missions: 80 });
  assert.equal(paid.earned - plain.earned, 80);
  assert.equal(recordRunEnd({ ...defaultProfile(), tiers: { missionRate: 5 } }, { missions: 100 }).missionPay, 140);
});

test('missions, feats and the daily date come back with a resumed run, and nonsense does not', () => {
  const run = createCleanRun(9);
  Object.assign(run, { missions: dealMissions(9, 2), feats: { stagger: 2, frenzy: 4 }, daily: '2026-12-22' });
  const saved = parseRunCheckpoint(JSON.stringify(serializeRunCheckpoint(run)));
  assert.deepEqual([saved.missions, saved.feats, saved.daily], [run.missions, { frenzy: 4, stagger: 2 }, '2026-12-22']);
  const odd = JSON.parse(JSON.stringify(serializeRunCheckpoint(run)));
  odd.missions[0].target = 7; odd.daily = 'soon'; odd.feats = { gates: -3, other: 5 };
  const cleaned = parseRunCheckpoint(odd);
  assert.deepEqual([cleaned.missions, cleaned.feats, cleaned.daily], [null, {}, null]);
  // A run saved before missions existed still resumes.
  for (const key of ['missions', 'feats', 'daily']) delete odd[key];
  assert.equal(parseRunCheckpoint(odd).wave, 1);
  for (const feat of FEATS) assert.match(source, new RegExp(`countFeat\\('${feat}'\\)`));
});

test('the daily run: one date and one seed for the world, best of the day kept, no bought advantage', () => {
  const late = Date.parse('2026-12-22T23:59:59Z');
  assert.equal(dailyDate(late), '2026-12-22'); assert.equal(dailyDate(late + 1000), '2026-12-23');
  assert.equal(dailySeed('2026-12-22'), dailySeed('2026-12-22'));
  assert.notEqual(dailySeed('2026-12-22'), dailySeed('2026-12-23'));
  assert.equal(dailyLabel('2026-12-22'), 'Dec 22');
  const box = storage();
  let { daily, best } = recordDaily(loadDaily(box), { date: '2026-12-22', score: 500, wave: 4 }, box);
  assert.deepEqual([daily, best], [{ date: '2026-12-22', score: 500, wave: 4, tries: 1 }, false]);
  ({ daily, best } = recordDaily(loadDaily(box), { date: '2026-12-22', score: 900, wave: 3 }, box));
  assert.deepEqual([daily, best], [{ date: '2026-12-22', score: 900, wave: 4, tries: 2 }, true]);
  assert.equal(dailyBest(daily, '2026-12-23'), null);
  // Yesterday's run finished after midnight leaves today's best alone.
  recordDaily(daily, { date: '2026-12-23', score: 50, wave: 1 }, box);
  assert.equal(recordDaily(loadDaily(box), { date: '2026-12-22', score: 9e9, wave: 30 }, box).daily.date, '2026-12-23');
  box.setItem(DAILY_KEY, '{"date":"x"}'); assert.equal(loadDaily(box), null);
  assert.match(source, /startingBonuses\(daily \? null : profile\)/);
  assert.deepEqual(startingBonuses(null), { power: 0, troops: 0, plates: 0, points: 0, frenzy: 0 });
});

test('multiplier gates: doubling helps a thin squad once a chapter, tripling is lent for one wave', () => {
  const player = { ...initialPlayer(), troops: 20 };
  assert.equal(applyGate(player, DOUBLE_GATE).troops, 40);
  assert.equal(applyGate(player, TRIPLE_GATE).troops, 60);
  assert.equal(GATE_LIBRARY.some(gate => gate.id === 'double' || gate.id === 'triple'), false, 'never drawn from the ordinary mix');
  assert.equal(multiplierGate(1, player), null, 'the first wave teaches the plain gates');
  assert.equal(multiplierGate(4, { ...player, troops: thinSquad(4) }), DOUBLE_GATE);
  assert.equal(multiplierGate(4, { ...player, troops: thinSquad(4) + 1 }), null);
  assert.equal(multiplierGate(4, player, { double: 2 }), null);
  for (const wave of [5, 8, 11, 14]) assert.equal(multiplierGate(wave, { ...player, troops: 500 }), TRIPLE_GATE);
  for (const wave of [3, 4, 6, 7, 9]) assert.equal(multiplierGate(wave, { ...player, troops: 500 }), null);
  assert.deepEqual(gateSignLines(TRIPLE_GATE.title), ['×3']);
  assert.deepEqual(gateSignLines(DOUBLE_GATE.title), ['×2']);
  const view = gateChoiceView({ neutralLane: 1, gates: [{ ...TRIPLE_GATE, lane: 0 }, { ...DOUBLE_GATE, lane: 2 }] });
  assert.deepEqual(view.choices[0].effects, ['×3 SQUAD', 'THIS WAVE ONLY'], 'the choice panel says it is only lent');
});

test('lent soldiers fall first and only the ones still standing leave', () => {
  assert.deepEqual(returnBorrowed({ troops: 90, borrowed: 60, veterans: 4 }, 0), { leaving: 60, player: { troops: 30, veterans: 4, borrowed: 0 } });
  assert.equal(returnBorrowed({ troops: 70, borrowed: 60 }, 20).player.troops, 30);
  assert.equal(returnBorrowed({ troops: 25, borrowed: 60 }, 65).player.troops, 25);
  assert.equal(returnBorrowed({ troops: 3, borrowed: 60 }, 0).player.troops, 1, 'the squad never vanishes');
  assert.equal(returnBorrowed({ troops: 12 }).leaving, 0);
});

test('every boss special leaves a lane open at every moment, and its spot opens after the last strike', () => {
  for (const archetype of Object.keys(BOSS_MOVES)) for (const phase of [1, 2, 3]) for (const lane of [0, 1, 2]) for (const serial of [1, 5, 9, 13]) {
    const strikes = specialStrikes(archetype, { lane, serial, phase });
    for (let time = 0; time < 6; time += .05) {
      const marked = new Set(strikes.filter(strike => time >= strike.wait && time < strike.wait + strike.warn).map(strike => strike.lane));
      assert.ok(marked.size <= 2, `${archetype} at ${time.toFixed(2)}`);
    }
    assert.ok(strikes.every(strike => strike.warn >= .6), 'long enough to step aside');
    assert.ok(opensAfter(strikes) > Math.max(...strikes.map(strike => strike.wait + strike.warn)));
    const weak = createWeakSpot(archetype, serial);
    assert.ok(Math.abs(weak.spot.x) < .45 && weak.spot.y < 0 && weak.spot.y > -1);
  }
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(isSpecialTurn), [false, true, false, false, false, true, true]);
});

test('a boss staggers once per opening, on the hit that earns it', () => {
  const weak = createWeakSpot('engine', 1);
  assert.equal(hitWeakSpot(weak, 1000 * STAGGER_SHARE - 1, 1000), false);
  assert.equal(hitWeakSpot(weak, 5, 1000), true);
  assert.equal(hitWeakSpot(weak, 500, 1000), false);
});

test('new field upgrades start at nothing, and looks change only the picture', () => {
  assert.equal(META_TRACKS.length, 8);
  const full = { ...defaultProfile(), tiers: { startingPlates: 12, startingPoints: 12, frenzyTime: 15 } };
  assert.deepEqual(startingBonuses(full), { power: 0, troops: 0, plates: 6, points: 600, frenzy: 1.5 });
  const poor = { ...defaultProfile(), salvage: 399 };
  assert.equal(buyLook(poor, 'jade').ok, false);
  const bought = buyLook({ ...poor, salvage: 450 }, 'jade');
  assert.deepEqual([bought.ok, bought.profile.salvage, bought.profile.look], [true, 50, 'jade']);
  assert.equal(buyLook(bought.profile, 'jade').ok, false, 'never sold twice');
  assert.equal(buyLook({ ...poor, salvage: 1e6 }, 'arctic').ok, false, 'an earned look has no price');
  assert.equal(hasLook(poor, 'arctic', 8), false); assert.equal(hasLook(poor, 'arctic', 9), true);
  assert.equal(wornLook({ ...poor, look: 'night' }, 3), 'blue');
  assert.deepEqual(startingBonuses(bought.profile), startingBonuses(poor));
  assert.deepEqual(normalizeProfile({ looks: ['jade', 'jade', 'arctic', 'red'], look: 'pink' }).looks, ['jade']);
});

test('a look repaints blue cloth and leaves skin, webbing and see-through pixels alone', () => {
  for (const { id, paint } of SQUAD_LOOKS) {
    if (!paint) continue;
    const cloth = [30, 70, 200, 255], skin = [190, 125, 90, 255], webbing = [40, 44, 50, 255], empty = [20, 60, 200, 0];
    const data = repaint(Uint8ClampedArray.from([...cloth, ...skin, ...webbing, ...empty]), paint);
    assert.notDeepEqual([...data.slice(0, 4)], cloth, id);
    assert.deepEqual([...data.slice(4)], [...skin, ...webbing, ...empty], id);
    assert.ok(!(data[0] > data[1] + 40 && data[0] > data[2] + 40), `${id} never reads as an enemy`);
  }
});

test('the score card carries the numbers of the run and no invented ones', () => {
  assert.equal(cardText({ wave: 12, score: 512345.2 }), 'Blastline: Wave 12, 512,345 points. Can you hold the bridge longer?');
  assert.match(cardText({ wave: 3, score: 10, daily: 'Dec 22' }), /daily run, Dec 22: Wave 3/);
  const written = [], gradient = { addColorStop() {} };
  const target = new Proxy({ measureText: text => ({ width: text.length * 10 }), fillText: text => written.push(text), createLinearGradient: () => gradient },
    { get: (object, key) => object[key] ?? (() => {}), set: () => true });
  drawScoreCard(target, { wave: 12, score: 512345, kills: 4321, streak: 210, bosses: 3, mode: 'Veteran', daily: '', missions: { done: 2, all: 3 } });
  for (const text of ['VETERAN RUN', 'WAVE 12', '512,345 POINTS', '4,321', '210', '3', '2 OF 3 MISSIONS DONE', 'blastline.sighton.ca']) assert.ok(written.includes(text), text);
});

test('both barrels of the veteran rifle are painted where its rounds leave', () => {
  assert.equal(TWIN_OFFSET, SQUAD_VETERAN_BARREL_OFFSET);
});

test('a run that took a wide-form gate can still be resumed', () => {
  const run = createCleanRun(3);
  run.player = applyGate(run.player, GATE_LIBRARY.find(gate => gate.id === 'glass-cannon'));
  assert.equal(run.player.formationDensity, -1);
  assert.equal(parseRunCheckpoint(JSON.stringify(serializeRunCheckpoint(run)))?.player.formationDensity, -1);
  run.player.formationDensity = -40;
  assert.ok(parseRunCheckpoint(JSON.stringify(serializeRunCheckpoint(run))).player.formationDensity > -10);
});
