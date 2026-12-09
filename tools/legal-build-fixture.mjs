// Build through production purchasing rules, rather than assigning unrelated
// capped statistics. Progression/points are explicitly supplied QA prerequisites.
export function makeLegalAdvancedBuild(core) {
  let session = core.createCleanRun(909, 'elite');
  session.wave = 192;
  session.bossesDefeated = 64;
  session.points = 1_000_000_000;
  session.armoryPicks = 0;
  const initialPoints = session.points;
  const purchases = [];
  let visit = 1;
  function buy(id) {
    if (session.armoryPicks >= core.MAX_PICKS_PER_VISIT) { session.armoryPicks = 0; visit += 1; }
    const result = core.purchaseUpgrade(session, id);
    if (!result.ok) throw new Error(`Legal advanced fixture purchase rejected: ${id} (${result.reason})`);
    session = result.session;
    purchases.push({ id, visit, cost: result.cost, picksThisVisit: session.armoryPicks });
  }
  for (let count = 0; count < 10; count += 1) buy('reinforcements');
  for (const id of ['fireRate', 'multishot', 'piercing', 'ricochet']) {
    let count = 0;
    while (!core.isUpgradeCapped(session, id)) {
      if (count++ > 200) throw new Error(`Unbounded fixture purchase loop: ${id}`);
      buy(id);
    }
  }
  const lines = core.buildLines(session);
  const items = core.buildItemCount(session);
  const itemCap = core.itemCapFor(session);
  if (lines.length > core.MAX_BUILD_LINES || items > itemCap || visit > session.wave) throw new Error('Legal advanced fixture exceeded its declared progression budget');
  return {
    kind: 'Funded late-run four-line build purchased through production rules; not a naturally played run.',
    prerequisites: { wave: 192, bossesDefeated: 64, suppliedPoints: initialPoints },
    lines, items, itemCap, visits: visit, pointsSpent: initialPoints - session.points, purchases,
    player: session.player, upgradeTiers: session.upgradeTiers, purchaseCounts: session.purchaseCounts,
  };
}
