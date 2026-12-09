export function analyzeCpuProfile(profile) {
  const nodes = new Map(profile.nodes.map(node => [node.id, node]));
  const parents = new Map();
  for (const node of nodes.values()) for (const child of node.children || []) parents.set(child, node.id);
  const identity = frame => JSON.stringify([frame.functionName || '(anonymous)', frame.url || '', frame.lineNumber + 1]);
  const functions = new Map();
  const stacks = new Map();
  for (let index = 0; index < (profile.samples || []).length; index += 1) {
    let node = nodes.get(profile.samples[index]);
    const weight = (profile.timeDeltas?.[index] || 0) / 1000;
    const seen = new Set();
    const stack = [];
    let leaf = true;
    while (node) {
      const frame = node.callFrame;
      const key = identity(frame);
      let entry = functions.get(key);
      if (!entry) {
        entry = { function: frame.functionName || '(anonymous)', url: frame.url || '', line: frame.lineNumber + 1, selfSamples: 0, inclusiveSamples: 0, selfWeightedMs: 0, inclusiveWeightedMs: 0 };
        functions.set(key, entry);
      }
      if (leaf) { entry.selfSamples += 1; entry.selfWeightedMs += weight; leaf = false; }
      if (!seen.has(key)) { entry.inclusiveSamples += 1; entry.inclusiveWeightedMs += weight; seen.add(key); }
      stack.push({ function: entry.function, url: entry.url, line: entry.line });
      node = nodes.get(parents.get(node.id));
    }
    const key = JSON.stringify(stack);
    const existing = stacks.get(key) || { samples: 0, weightedMs: 0, stack };
    existing.samples += 1; existing.weightedMs += weight;
    stacks.set(key, existing);
  }
  return {
    samples: profile.samples?.length || 0,
    warning: 'Sampler-weighted durations include scheduling/throttling effects and are not unthrottled function costs. Inclusive counts overlap. Idle samples under CPU emulation do not prove free execution capacity.',
    functions: [...functions.values()].sort((a, b) => b.selfSamples - a.selfSamples),
    stacks: [...stacks.values()].sort((a, b) => b.samples - a.samples),
  };
}

export function analyzeTrace(trace) {
  const events = trace.traceEvents || trace;
  const threadNames = new Map();
  for (const event of events) if (event.ph === 'M' && event.name === 'thread_name') threadNames.set(`${event.pid}:${event.tid}`, event.args?.name || 'unknown');
  const groups = new Map();
  for (const event of events) {
    if (event.ph !== 'X' || !(event.dur > 0)) continue;
    const thread = threadNames.get(`${event.pid}:${event.tid}`) || `${event.pid}:${event.tid}`;
    const key = JSON.stringify([thread, event.name]);
    const group = groups.get(key) || { thread, event: event.name, count: 0, totalMs: 0, threadCpuMs: 0, maxMs: 0 };
    group.count += 1;
    group.totalMs += event.dur / 1000;
    group.threadCpuMs += (event.tdur || 0) / 1000;
    group.maxMs = Math.max(group.maxMs, event.dur / 1000);
    groups.set(key, group);
  }
  return {
    events: events.length,
    threads: [...threadNames].map(([id, name]) => ({ id, name })),
    warning: 'Trace event durations are inclusive and may overlap across nesting and threads. Do not sum them as a wall-clock or CPU budget. A missing GPU event is not evidence of zero GPU work.',
    timings: [...groups.values()].sort((a, b) => b.totalMs - a.totalMs),
  };
}
