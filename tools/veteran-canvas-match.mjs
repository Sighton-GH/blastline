// Exact physical comparison with explicit native translation representations.
// Raw residuals are always retained. No arbitrary observed offset is fitted.
export function compareCanvasMuzzlePair(args, transform, dpr, expected, anchor) {
  const epsilon = 1e-6;
  if (args.length !== 4 || transform.length !== 6 || expected.length !== 2 ||
      ![...args, ...transform, dpr, anchor.x, anchor.y, ...expected.flatMap(p => [p.x, p.y])].every(Number.isFinite) ||
      dpr <= 0 || args[2] <= 0 || args[3] <= 0) return { match: false, reason: 'invalid-geometry' };
  const [dx, dy, dw, dh] = args, [a, b, c, d, e, f] = transform;
  const local = [-1, 1].map(barrel => ({ x: dx + dw / 2 + (anchor.x + barrel * .055) * dh, y: dy + dh + anchor.y * dh }));
  const projected = local.map(p => ({ x: (a * p.x + c * p.y + e) / dpr, y: (b * p.x + d * p.y + f) / dpr }));
  const rawError = Math.max(...projected.map((p, i) => Math.hypot(p.x - expected[i].x, p.y - expected[i].y)));
  // The firing pair independently defines the expected rotation and uniform
  // scale. Never fit these coefficients to the recorded Canvas transform.
  const expectedA = (expected[1].x - expected[0].x) * dpr / (.11 * dh);
  const expectedB = (expected[1].y - expected[0].y) * dpr / (.11 * dh);
  const expectedC = -expectedB, expectedD = expectedA;
  const linearError = Math.max(...local.map(p => Math.hypot((a - expectedA) * p.x + (c - expectedC) * p.y,
    (b - expectedB) * p.x + (d - expectedD) * p.y) / dpr));
  const scaleError = Math.abs(Math.hypot(expectedA, expectedB) / dpr - 1) * dh;
  const translations = expected.map((p, i) => ({
    x: p.x * dpr - expectedA * local[i].x - expectedC * local[i].y,
    y: p.y * dpr - expectedB * local[i].x - expectedD * local[i].y,
  }));
  const coherenceError = Math.hypot(translations[0].x - translations[1].x, translations[0].y - translations[1].y) / dpr;
  const ideal = { x: (translations[0].x + translations[1].x) / 2, y: (translations[0].y + translations[1].y) / 2 };
  // These are independent native representation models, not offsets fitted
  // from the observed residual. One model supplies both axes and both bores.
  const candidates = [
    { path: 'exact', ...ideal },
    { path: 'float32-css-translation', x: Math.fround(ideal.x / dpr) * dpr, y: Math.fround(ideal.y / dpr) * dpr },
    { path: 'float32-device-translation', x: Math.fround(ideal.x), y: Math.fround(ideal.y) },
  ].map(candidate => {
    const modeled = local.map(p => ({ x: (expectedA * p.x + expectedC * p.y + candidate.x) / dpr,
      y: (expectedB * p.x + expectedD * p.y + candidate.y) / dpr }));
    return { ...candidate, error: Math.max(...modeled.map((p, i) => Math.hypot(p.x - projected[i].x, p.y - projected[i].y))) };
  });
  const model = candidates.reduce((best, candidate) => !best || candidate.error < best.error ? candidate : best, null);
  return { match: linearError <= epsilon && scaleError <= epsilon && coherenceError <= epsilon && model.error <= epsilon,
    rawError, precisionError: model.error, linearError, scaleError, coherenceError, model: model.path,
    expectedLinear: [expectedA, expectedB, expectedC, expectedD], idealTranslation: ideal, translations, candidates, projected };
}
