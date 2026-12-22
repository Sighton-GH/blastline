export const GATE_LANE_NAMES = Object.freeze(['LEFT', 'CENTRE', 'RIGHT']);

// Lane-contained physical signs show matching values; the adjacent read-only
// choice panel retains every full effect and unit from the real definition.
export function gateSignLines(title) {
  return String(title).split(' / ').filter(line => line !== 'THIS WAVE ONLY').map(line => line.match(/^[+\-−×]?\d+(?:\.\d+)?%?/)?.[0] || line.split(/\s+/)[0]);
}

export function gateChoiceView(encounter) {
  return {
    neutralLane:encounter.neutralLane,
    neutralLabel:`${GATE_LANE_NAMES[encounter.neutralLane]} · NO CHANGE`,
    choices:[...encounter.gates].sort((a,b)=>a.lane-b.lane).map(gate=>({
      lane:gate.lane,laneLabel:`${GATE_LANE_NAMES[gate.lane]} LANE`,tone:gate.tone,
      effects:String(gate.title ?? gate.text ?? gate.value ?? '').split(' / '),
    })),
  };
}
