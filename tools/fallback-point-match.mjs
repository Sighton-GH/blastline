// Compare an actual Canvas aperture centre with its real emitted origin.
// Native translation representations are explicit; the physical tolerance stays1e-6.
export function matchFallbackPoint(point, matrix, dpr, expected, lean) {
  const epsilon = 1e-6;
  if (![...point, ...matrix, dpr, expected.x, expected.y, lean].every(Number.isFinite) ||
      point.length !== 2 || matrix.length !== 6 || dpr <= 0) return { match: false, reason: 'invalid-input' };
  const [x, y] = point, [a, b, c, d, e, f] = matrix;
  const ca = Math.cos(lean) * dpr, sa = Math.sin(lean) * dpr;
  const linearError = Math.max(Math.abs(a-ca), Math.abs(b-sa), Math.abs(c+sa), Math.abs(d-ca)) * Math.max(1, Math.hypot(x,y)) / dpr;
  const ideal = { x: expected.x * dpr - ca * x + sa * y, y: expected.y * dpr - sa * x - ca * y };
  const projected = { x: (a*x+c*y+e)/dpr, y: (b*x+d*y+f)/dpr };
  const models = [
    { model: 'exact', ...ideal },
    { model: 'float32-css-translation', x: Math.fround(ideal.x/dpr)*dpr, y: Math.fround(ideal.y/dpr)*dpr },
    { model: 'float32-device-translation', x: Math.fround(ideal.x), y: Math.fround(ideal.y) },
  ].map(candidate => ({ ...candidate, error: Math.hypot(e-candidate.x, f-candidate.y)/dpr }));
  const best = models.reduce((a,b) => a.error <= b.error ? a : b);
  return { match: linearError <= epsilon && best.error <= epsilon, linearError,
    precisionError: best.error, rawError: Math.hypot(projected.x-expected.x, projected.y-expected.y),
    model: best.model, projected, ideal, models };
}

