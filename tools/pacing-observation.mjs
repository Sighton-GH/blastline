// Snapshot the few residual-enemy fields needed by the policy observer.
// The QA API deliberately exposes a cached aim object. Copy its scalar values:
// retaining that reference rewrites old observations as pooled actors move.
export function snapshotResidualEnemy(enemy, live) {
  return {
    id: enemy.id, type: enemy.type, x: enemy.x, y: enemy.y, hp: enemy.hp,
    shield: enemy.shield, alpha: enemy.alpha, eligible: enemy.damageEligible,
    aim: enemy.aim ? { x: enemy.aim.x, y: enemy.aim.y } : null,
    speed: live?.speed, formation: live?.formation,
    hordeId: live?.hordeId, hordeRow: live?.hordeRow,
  };
}
