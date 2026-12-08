// A defeated enemy has an immutable damage/death audit. A live enemy that
// breaches the squad is also marked dead, but never increments kills or gains
// that audit. Later corpse drift/fade must not replace the actual hit event.
export function assessObservedKillVisibility(observation) {
  const deaths=observation.deaths||[],audit=observation.audit?.killViz;
  const kills=deaths.filter(record=>record.death?.exact!=null);
  const removals=deaths.filter(record=>record.death?.exact==null);
  const complete=Number.isInteger(observation.state?.kills)&&observation.state.kills>0&&
    kills.length===observation.state.kills&&kills.length===audit?.kills&&
    new Set(deaths.map(record=>record.id)).size===deaths.length;
  const unexplainedRemovals=removals.filter(record=>!(record.death?.hp>0));
  return {
    kills,removals,unexplainedRemovals,
    complete,
    eventsClearAndOpaque:kills.length>0&&kills.every(record=>record.death.exact.alpha===1&&record.death.exact.bodyClear===true&&record.death.exact.damageEligible===true),
    observedBodiesClear:kills.length>0&&kills.every(record=>record.death.visible?.fullyClear===true),
    neverDrawnKills:kills.filter(record=>!record.death.exact.visibleDrawFrames),
    corpseAlphaObservations:kills.filter(record=>record.death.alpha!==record.death.exact.alpha).map(record=>({
      id:record.id,event:record.death.exact,observed:{time:record.death.time,y:record.death.y,alpha:record.death.alpha},
    })),
  };
}
