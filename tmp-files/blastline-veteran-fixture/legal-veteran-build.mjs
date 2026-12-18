// Purchase every upgrade through the same core transactions used by armory UI.
export function makeLegalAdvancedBuild(core) {
  let session = core.createCleanRun(909, 'elite');
  session.wave = 192;
  session.bossesDefeated = 64;
  session.points = 1_000_000_000;
  let visit = 1;
  const suppliedPoints = session.points;
  const purchases = [];
  function buy(id) {
    if (session.armoryPicks >= core.MAX_PICKS_PER_VISIT) {
      session.armoryPicks = 0;
      visit += 1;
    }
    const result = core.purchaseUpgrade(session, id);
    if (!result.ok) throw Error(`Purchase rejected: ${id} (${result.reason})`);
    session = result.session;
    purchases.push({ id, cost: result.cost, visit, picksThisVisit: session.armoryPicks });
  }
  while (session.player.troops < 120) buy('reinforcements');
  while (!core.isUpgradeCapped(session, 'veteranTraining')) buy('veteranTraining');
  for (const id of ['multishot', 'piercing']) {
    while (!core.isUpgradeCapped(session, id)) buy(id);
  }
  const itemCap = core.itemCapFor(session);
  while (core.buildItemCount(session) < itemCap && !core.isUpgradeCapped(session, 'fireRate')) buy('fireRate');
  const lines = core.buildLines(session);
  const items = core.buildItemCount(session);
  if (session.player.veterans < 60 || lines.length > core.MAX_BUILD_LINES || items > itemCap || visit > session.wave) {
    throw Error('Veteran fixture did not reach the declared legal purchase and population bounds');
  }
  return {
    kind: 'Funded late-run veteran-intensive build purchased through production rules.',
    prerequisites: { wave: 192, bossesDefeated: 64, suppliedPoints },
    lines, items, itemCap, visits: visit, pointsSpent: suppliedPoints - session.points, purchases,
    player: session.player, upgradeTiers: session.upgradeTiers, purchaseCounts: session.purchaseCounts,
  };
}
