// Solid-body outlines fitted to the exact v1 runtime alpha at all three LODs.
// Rows are [baseline-relative y, left extent, right extent] in actor-height
// units. They retain the real cab/fender recesses and modest asymmetry instead
// of enclosing transparent corners in a box. The old broad-phase envelope,
// aim centre, actor ground position and mounted weapon geometry stay unchanged.
// Alpha calibration SHA-256: 9d22ad5cf55f3e7dfb0cc41944c7f7e70ceb951f6c21abc55dd2ef525cc74fd0.
// No pixel data or per-query temporary objects enter the collision hot path.
const PROFILES = Object.freeze({
  technical: Object.freeze([
    Object.freeze([-0.38749514563106796, 0.04120776699029125, 0.04012038834951457]),
    Object.freeze([-0.38423300970873786, 0.04446990291262135, 0.04338252427184467]),
    Object.freeze([-0.3831456310679612, 0.10101359223300968, 0.099926213592233]),
    Object.freeze([-0.36792233009708736, 0.13146019417475727, 0.13037281553398058]),
    Object.freeze([-0.34726213592233013, 0.14124660194174757, 0.1401592233009709]),
    // The source's one-row shoulder ledge vanishes under small-LOD raster
    // minification. This shallow diagonal stays inside all source masks and
    // removes that faint corner without losing the neighbouring solid armor.
    Object.freeze([-0.3426747572815534, 0.15429514563106794, 0.1532077669902913]),
    Object.freeze([-0.3298640776699029, 0.16408155339805822, 0.16299417475728153]),
    Object.freeze([-0.3211650485436893, 0.16625631067961164, 0.16516893203883495]),
    Object.freeze([-0.31355339805825244, 0.1847417475728155, 0.18474174757281556]),
    Object.freeze([-0.28636893203883496, 0.1977902912621359, 0.1977902912621359]),
    Object.freeze([-0.27332038834951455, 0.2097514563106796, 0.2086640776699029]),
    Object.freeze([-0.24178640776699029, 0.2108388349514563, 0.2108388349514563]),
    Object.freeze([-0.18089320388349514, 0.2184504854368932, 0.2184504854368932]),
    Object.freeze([-0.14718446601941748, 0.2249747572815534, 0.2249747572815534]),
    Object.freeze([-0.14500970873786406, 0.22388737864077668, 0.22280000000000003]),
    Object.freeze([-0.13413592233009713, 0.23693592233009705, 0.23584854368932043]),
    Object.freeze([-0.07976699029126216, 0.2488, 0.24780970873786404]),
    Object.freeze([-0.0612815533980583, 0.24563495145631067, 0.24563495145631067]),
    Object.freeze([0, 0.24672233009708736, 0.24633398058252426]),
  ]),
  transport: Object.freeze([
    Object.freeze([-0.48429268292682925, 0.02748292682926832, 0.026117073170731732]),
    Object.freeze([-0.48292682926829267, 0.05343414634146341, 0.05343414634146341]),
    Object.freeze([-0.4801951219512195, 0.05753170731707317, 0.05753170731707317]),
    Object.freeze([-0.4788292682926829, 0.14767804878048782, 0.14767804878048782]),
    Object.freeze([-0.47063414634146344, 0.16133658536585366, 0.15997073170731704]),
    Object.freeze([-0.46926829268292686, 0.18455609756097563, 0.1845560975609756]),
    Object.freeze([-0.4446829268292683, 0.22280000000000003, 0.22280000000000003]),
    Object.freeze([-0.38321951219512196, 0.25694634146341466, 0.25558048780487813]),
    Object.freeze([-0.3817307317073171, 0.25805268292682926, 0.25780682926829274]),
    Object.freeze([-0.3791219512195122, 0.2760682926829269, 0.27606829268292693]),
    Object.freeze([-0.3586341463414634, 0.2973560975609757, 0.29599024390243903]),
    Object.freeze([-0.3053658536585366, 0.30748292682926837, 0.3061170731707317]),
    Object.freeze([-0.264390243902439, 0.3047512195121952, 0.30338536585365855]),
    Object.freeze([-0.2384390243902439, 0.3088, 0.3088]),
    Object.freeze([-0.09729725609756096, 0.3047512195121952, 0.30429237804878057]),
    Object.freeze([0, 0.3033853658536586, 0.3026048780487806]),
  ]),
});

function makeModel(type, centerY) {
  const rows = PROFILES[type].map(([y, left, right]) => Object.freeze({ y: y - centerY, left, right }));
  const vertices = rows.map(row => Object.freeze({ x: row.right, y: row.y }));
  for (let i = rows.length - 1; i >= 0; i--) vertices.push(Object.freeze({ x: -rows[i].left, y: rows[i].y }));
  const edges = vertices.map((a, index) => {
    const b = vertices[(index + 1) % vertices.length];
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    const tx = dx / length, ty = dy / length, nx = ty, ny = -tx;
    return Object.freeze({ nx, ny, offset: nx * a.x + ny * a.y, tx, ty,
      along: tx * a.x + ty * a.y, length,
      minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) });
  });
  const polygon = Object.freeze({ rows: Object.freeze(rows), vertices: Object.freeze(vertices), edges: Object.freeze(edges),
    minY: rows[0].y, maxY: rows.at(-1).y });
  // One simple concave outline, also used by the missing-art drawing fallback.
  return Object.freeze({ centerY, polygons: Object.freeze([polygon]) });
}

const MODELS = Object.freeze({ technical: makeModel('technical', -.20), transport: makeModel('transport', -.25) });

export function vehicleCollisionModel(type) { return MODELS[type] || null; }

function containsPolygon(polygon, x, y, height) {
  if (!(height > 0)) return false;
  x /= height; y /= height;
  if (y < polygon.minY || y > polygon.maxY) return false;
  const rows = polygon.rows;
  let lower = 0, upper = rows.length - 1;
  while (upper - lower > 1) {
    const middle = (lower + upper) >> 1;
    if (rows[middle].y < y) lower = middle; else upper = middle;
  }
  const a = rows[lower], b = rows[upper], fraction = (y - a.y) / (b.y - a.y);
  const left = a.left + (b.left - a.left) * fraction, right = a.right + (b.right - a.right) * fraction;
  return x >= -left && x <= right;
}

// Shared by the alpha audit and collision's initial-overlap test. Coordinates
// are screen-relative to the unchanged body centre, not the ground baseline.
export function vehicleBodyContains(model, x, y, height = 1) {
  return !!model && containsPolygon(model.polygons[0], x, y, height);
}

function circleEntry(x0, y0, x1, y1, radius) {
  const c = x0 * x0 + y0 * y0 - radius * radius;
  if (c <= 0) return 0;
  if ((x0 < -radius && x1 < -radius) || (x0 > radius && x1 > radius) ||
      (y0 < -radius && y1 < -radius) || (y0 > radius && y1 > radius)) return Infinity;
  const dx = x1 - x0, dy = y1 - y0, a = dx * dx + dy * dy;
  if (!a) return Infinity;
  const b = x0 * dx + y0 * dy, discriminant = b * b - a * c;
  if (discriminant < 0) return Infinity;
  const t = (-b - Math.sqrt(discriminant)) / a;
  return t >= 0 && t <= 1 ? t : Infinity;
}

// A circle contacts a simple outline either by beginning inside it, meeting an
// edge strip, or meeting a vertex circle. The first contact works for concave
// joins and convex corners. Relative translation and uniform depth scale keep
// support and segment extents linear in sweep time.
export function vehicleBodyScreenHitTime(model, x0, y0, x1, y1, height0, height1, radius) {
  if (!model) return Infinity;
  const polygon = model.polygons[0];
  if ((y0 < polygon.minY * height0 - radius && y1 < polygon.minY * height1 - radius) ||
      (y0 > polygon.maxY * height0 + radius && y1 > polygon.maxY * height1 + radius)) return Infinity;
  if (containsPolygon(polygon, x0, y0, height0)) return 0;

  let first = Infinity;
  const dx = x1 - x0, dy = y1 - y0, heightDelta = height1 - height0;
  for (let i = 0; i < polygon.edges.length; i++) {
    const edge = polygon.edges[i];
    if ((x0 < edge.minX * height0 - radius && x1 < edge.minX * height1 - radius) ||
        (x0 > edge.maxX * height0 + radius && x1 > edge.maxX * height1 + radius) ||
        (y0 < edge.minY * height0 - radius && y1 < edge.minY * height1 - radius) ||
        (y0 > edge.maxY * height0 + radius && y1 > edge.maxY * height1 + radius)) continue;

    // The edge bounds also enclose its start vertex. Check the rounded corner
    // here so a rejected edge needs no separate vertex sweep.
    const vertex = polygon.vertices[i];
    const corner = circleEntry(x0 - vertex.x * height0, y0 - vertex.y * height0,
      x1 - vertex.x * height1, y1 - vertex.y * height1, radius);
    if (corner === 0) return 0;
    if (corner < first) first = corner;

    const distance0 = edge.nx * x0 + edge.ny * y0 - edge.offset * height0;
    const distance1 = edge.nx * x1 + edge.ny * y1 - edge.offset * height1;
    if (Math.abs(distance0) <= radius) {
      const along = edge.tx * x0 + edge.ty * y0 - edge.along * height0;
      if (along >= 0 && along <= edge.length * height0) return 0;
    }
    let t = Infinity;
    if (distance0 > radius && distance1 <= radius) t = (distance0 - radius) / (distance0 - distance1);
    else if (distance0 < -radius && distance1 >= -radius) t = (distance0 + radius) / (distance0 - distance1);
    if (t >= first) continue;
    const height = height0 + heightDelta * t;
    const x = x0 + dx * t, y = y0 + dy * t;
    const along = edge.tx * x + edge.ty * y - edge.along * height;
    if (along >= 0 && along <= edge.length * height) first = t;
  }
  return first;
}
