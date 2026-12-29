import type { DieKind } from "../model";

export type Vec = [number, number, number];
export type Mat = [Vec, Vec, Vec];
export type Facet = {
  ids: number[];
  center: Vec;
  normal: Vec;
  x: Vec;
  y: Vec;
  radius: number;
  value: number;
};
export type Solid = { vertices: Vec[]; facets: Facet[] };
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const minus = (a: Vec, b: Vec): Vec => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
export const plus = (a: Vec, b: Vec): Vec => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
export const times = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (v: Vec) => Math.hypot(...v);
export const unit = (v: Vec) => times(v, 1 / len(v));
export const apply = (m: Mat, v: Vec): Vec => [
  dot(m[0], v),
  dot(m[1], v),
  dot(m[2], v),
];
export const mul = (a: Mat, b: Mat): Mat =>
  a.map((row) =>
    [0, 1, 2].map(
      (j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j],
    ),
  ) as Mat;
const transpose = (m: Mat): Mat => [
  [m[0][0], m[1][0], m[2][0]],
  [m[0][1], m[1][1], m[2][1]],
  [m[0][2], m[1][2], m[2][2]],
];
/** Inverse of the Z-Y-X rotation matrix used below. The singular case keeps
 * the complete orientation by expressing the two coincident axes as Z only. */
function euler(m: Mat): Vec {
  const cosY = Math.hypot(m[0][0], m[1][0]);
  const y = Math.atan2(-m[2][0], cosY);
  return cosY > 1e-10
    ? [Math.atan2(m[2][1], m[2][2]), y, Math.atan2(m[1][0], m[0][0])]
    : [0, y, Math.atan2(-m[0][1], m[1][1])];
}
export function rotation(ax: number, ay: number, az: number): Mat {
  const x = Math.cos(ax),
    X = Math.sin(ax),
    y = Math.cos(ay),
    Y = Math.sin(ay),
    z = Math.cos(az),
    Z = Math.sin(az);
  return [
    [z * y, z * Y * X - Z * x, z * Y * x + Z * X],
    [Z * y, Z * Y * X + z * x, Z * Y * x - z * X],
    [-Y, y * X, y * x],
  ];
}

// Coplanar sets become single polygons (no fictitious diagonal across pentagons or kites).
function hull(vertices: Vec[]): Facet[] {
  const mapped = new Map<string, Facet>();
  for (let i = 0; i < vertices.length; i++)
    for (let j = i + 1; j < vertices.length; j++)
      for (let k = j + 1; k < vertices.length; k++) {
        const raw = cross(
          minus(vertices[j], vertices[i]),
          minus(vertices[k], vertices[i]),
        );
        if (len(raw) < 1e-8) continue;
        let n = unit(raw);
        if (dot(n, vertices[i]) < 0) n = times(n, -1);
        const distance = dot(n, vertices[i]);
        if (distance < 1e-6) continue;
        const offsets = vertices.map((v) => dot(n, v) - distance);
        if (offsets.some((d) => d > 1e-6)) continue;
        const ids = offsets.flatMap((d, t) => (Math.abs(d) < 1e-6 ? [t] : [])),
          key = ids.join(",");
        if (mapped.has(key)) continue;
        const center = times(
          ids.reduce((s, t) => plus(s, vertices[t]), [0, 0, 0] as Vec),
          1 / ids.length,
        );
        const base = unit(minus(vertices[ids[0]], center)),
          side = cross(n, base);
        const angle = (idx: number) =>
          Math.atan2(
            dot(minus(vertices[idx], center), side),
            dot(minus(vertices[idx], center), base),
          );
        ids.sort((a, b) => angle(a) - angle(b));
        let y: Vec = unit(minus(vertices[ids[0]], center));
        if (ids.length === 4) {
          // Kite: place the long axis vertically; square: orient text parallel to an edge.
          const diagonal = minus(vertices[ids[0]], vertices[ids[2]]),
            alt = minus(vertices[ids[1]], vertices[ids[3]]);
          y =
            Math.abs(len(diagonal) - len(alt)) > 0.001
              ? unit(len(diagonal) > len(alt) ? diagonal : alt)
              : unit(minus(vertices[ids[1]], vertices[ids[0]]));
        }
        const x = unit(cross(y, n));
        const radius = Math.min(
          ...ids.map((idx, t) => {
            const a = vertices[idx],
              b = vertices[ids[(t + 1) % ids.length]];
            return len(cross(minus(center, a), minus(b, a))) / len(minus(b, a));
          }),
        );
        mapped.set(key, { ids, center, normal: n, x, y, radius, value: 0 });
      }
  return [...mapped.values()];
}
const signs = [-1, 1],
  p = (1 + Math.sqrt(5)) / 2;
const cube: Vec[] = signs.flatMap((a) =>
  signs.flatMap((b) => signs.map((c) => [a, b, c] as Vec)),
);
const cyclic = (a: Vec): Vec[] => [a, [a[2], a[0], a[1]], [a[1], a[2], a[0]]];
const product = (a: number, b: number) =>
  signs.flatMap((s) => signs.flatMap((t) => cyclic([0, s * a, t * b])));
const h = Math.sqrt(Math.sin(Math.PI / 5) ** 2 - Math.sin(Math.PI / 10) ** 2);
const antiprism: Vec[] = Array.from({ length: 10 }, (_, i) => {
  const a = (i * Math.PI) / 5;
  return [Math.cos(a), Math.sin(a), i % 2 ? h : -h];
});
const kites: Vec[] = hull(antiprism).map((f) =>
  times(f.normal, 1 / dot(f.normal, f.center)),
);
const shapes: Record<DieKind, Vec[]> = {
  d4: cube.filter((a) => a[0] * a[1] * a[2] > 0),
  d6: cube,
  d8: cyclic([1, 0, 0]).concat(cyclic([-1, 0, 0])),
  d10: kites,
  percent: kites,
  d12: [...cube, ...product(1 / p, p)],
  d20: product(1, p),
};
function build(kind: DieKind): Solid {
  const points = shapes[kind],
    factor = 1 / Math.max(...points.map(len)),
    vertices = points.map((v) => times(v, factor)),
    facets = hull(vertices);
  const ten = kind === "d10" || kind === "percent",
    low = ten ? 0 : 1,
    high = ten ? 9 : facets.length;
  const assigned = new Set<Facet>();
  let count = 0;
  for (const f of facets) {
    if (assigned.has(f)) continue;
    const val = low + count++;
    f.value = val;
    assigned.add(f);
    const opposite = facets.find(
      (other) => !assigned.has(other) && dot(other.normal, f.normal) < -0.99999,
    );
    if (opposite) {
      opposite.value = high + low - val;
      assigned.add(opposite);
    }
  }
  if (kind === "percent") for (const f of facets) f.value *= 10;
  return { vertices, facets };
}
const cache = new Map<DieKind, Solid>();
export function geometry(kind: DieKind): Solid {
  if (!cache.has(kind)) cache.set(kind, build(kind));
  return cache.get(kind)!;
}

// View the upper winning face from above and slightly from the side. Tetrahedra instead
// rest on a face and use vertex numbers repeated on the three faces adjoining that tip.
export function restPose(kind: DieKind, value: number): Mat {
  const g = geometry(kind);
  if (kind === "d4") {
    const idx = Math.max(0, Math.min(3, value - 1)),
      up = g.vertices[idx],
      face = g.facets.find((f) => f.ids.includes(idx))!;
    const forward = unit(minus(face.normal, times(up, dot(face.normal, up))));
    return mul(rotation(0.38, 0.72, -0.035), [
      unit(cross(up, forward)),
      up,
      forward,
    ]);
  }
  const f = g.facets.find((f) => f.value === value) ?? g.facets[0];
  const tilt =
    kind === "d6" ? 0.53 : kind === "d10" || kind === "percent" ? 0.22 : 0.18;
  return mul(rotation(-tilt, kind === "d6" ? 0.57 : 0.2, -0.055), [
    f.x,
    f.y,
    f.normal,
  ]);
}
export function displayedValue(kind: DieKind, pose: Mat): number {
  const g = geometry(kind);
  if (kind === "d4") {
    const y = g.vertices.map((v) => apply(pose, v)[1]);
    return y.indexOf(Math.max(...y)) + 1;
  }
  return g.facets.reduce((a, b) =>
    dot(pose[2], a.normal) > dot(pose[2], b.normal) ? a : b,
  ).value;
}
export type ThrowPose = { pose: Mat; angles: Vec; lift: number; dx: number };
function rebound(t: number) {
  const arc = (a: number, b: number, amplitude: number) =>
    t < a || t >= b
      ? 0
      : (amplitude * 4 * (t - a) * (b - t)) / ((b - a) * (b - a));
  return (
    arc(0, 0.52, 0.3) +
    arc(0.52, 0.77, 0.13) +
    arc(0.77, 0.91, 0.047) +
    arc(0.91, 1, 0.012)
  );
}
export function poseAt(
  kind: DieKind,
  value: number,
  t: number,
  seed: number,
): ThrowPose {
  const rest = restPose(kind, value);
  if (t >= 1) return { pose: rest, angles: [0, 0, 0], lift: 0, dx: 0 };
  const momentum = (1 - t) ** 1.85,
    turn = (seed % 3) + 1;
  const angles: Vec = [
    momentum * (5.2 + turn * 1.25),
    momentum * (7.9 + turn * 0.82) * (seed % 2 ? -1 : 1),
    momentum * (1.9 + turn * 0.37),
  ];
  return {
    pose: mul(rotation(...angles), rest),
    angles,
    lift: rebound(t),
    dx: Math.sin(Math.PI * t) * (0.12 + turn * 0.014) * (seed % 2 ? -1 : 1),
  };
}

/** A push during a roll begins at the exact last rendered physical pose. Its
 * supplied destination can be a newly selected face, but the renderer never
 * draws entropy or decides the result. */
export function rethrowPose(
  kind: DieKind,
  value: number,
  t: number,
  seed: number,
  previous: ThrowPose,
): ThrowPose {
  if (t <= 0) return previous;
  if (t >= 1) return poseAt(kind, value, 1, seed);
  const twoPi = 2 * Math.PI;
  // Re-express the old absolute orientation in the NEW landing face basis.
  // Subtracting the old Euler angles alone cannot work when the target changes.
  const rest = restPose(kind, value);
  const start = euler(mul(previous.pose, transpose(rest)));
  const next = (a: number, positive: boolean, turns: number) =>
    positive
      ? (Math.ceil(a / twoPi) + turns) * twoPi
      : (Math.floor(a / twoPi) - turns) * twoPi;
  const end: Vec = [
    next(start[0], false, 1),
    next(start[1], seed % 2 === 1, 1),
    next(start[2], false, 0),
  ];
  const ease = 1 - (1 - t) ** 1.85;
  const angles = start.map((a, i) => a + (end[i] - a) * ease) as Vec;
  return {
    angles,
    pose: mul(rotation(...angles), rest),
    lift: Math.min(
      0.36,
      previous.lift * Math.max(0, 1 - t / 0.52) + rebound(t),
    ),
    dx: Math.max(
      -0.22,
      Math.min(
        0.22,
        previous.dx * (1 - t) +
          Math.sin(Math.PI * t) *
            (0.13 + (seed % 3) * 0.016) *
            (seed % 2 ? -1 : 1),
      ),
    ),
  };
}
