import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from './shared';
import type { GateProps } from './shared';
import { greeting } from '../scenes/copy';
const text = greeting.scenes.die.interaction;

type V = [number, number, number];
const phi = (1 + Math.sqrt(5)) / 2;
const vertices: V[] = [
  [-1, phi, 0],
  [1, phi, 0],
  [-1, -phi, 0],
  [1, -phi, 0],
  [0, -1, phi],
  [0, 1, phi],
  [0, -1, -phi],
  [0, 1, -phi],
  [phi, 0, -1],
  [phi, 0, 1],
  [-phi, 0, -1],
  [-phi, 0, 1],
];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const norm = (a: V): V => {
  const d = Math.sqrt(dot(a, a));
  return [a[0] / d, a[1] / d, a[2] / d];
};
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
// Each face of the solid is an equilateral triangle. The same geometry drives both
// the moving and resting object, so it never crossfades into a different die.
const faces: { i: number; j: number; k: number; normal: V; number: number }[] =
  [];
for (let i = 0; i < 12; i++)
  for (let j = i + 1; j < 12; j++)
    for (let k = j + 1; k < 12; k++) {
      const [a, b, c] = [vertices[i], vertices[j], vertices[k]];
      if (
        [sub(a, b), sub(b, c), sub(c, a)].every(
          (v) => Math.abs(dot(v, v) - 4) < 0.001
        )
      ) {
        faces.push({ i, j, k, normal: norm(add(add(a, b), c)), number: 0 });
      }
    }
const rim = [20, 2, 8, 14, 10, 5, 4, 9, 3, 15];
let fi = 0;
for (const f of faces)
  if (!f.number) {
    f.number = rim[fi++];
    const other = faces.find((b) => dot(b.normal, f.normal) < -0.9999)!;
    other.number = 21 - f.number;
  }
const f0 = faces[0],
  cz = f0.normal,
  cx = norm(sub(vertices[f0.j], vertices[f0.i])),
  cy = cross(cz, cx);
const view: V[] = vertices.map((v) => [dot(v, cx), dot(v, cy), dot(v, cz)]);
const rotate = (v: V, ax: number, ay: number, az: number): V => {
  const [x, y, z] = v,
    c = Math.cos,
    s = Math.sin;
  const x1 = x * c(ay) + z * s(ay),
    z1 = -x * s(ay) + z * c(ay);
  const y2 = y * c(ax) - z1 * s(ax),
    z2 = y * s(ax) + z1 * c(ax);
  return [x1 * c(az) - y2 * s(az), x1 * s(az) + y2 * c(az), z2];
};
const p2 = (v: V) => [160 + v[0] * 35, 78 - v[1] * 35];
const points = (a: number[][]) =>
  a.map((v) => v.map((n) => n.toFixed(2)).join(',')).join(' ');
function frameAt(ax: number, ay: number, az: number) {
  const vv = view.map((v) => rotate(v, ax, ay, az));
  return faces.map((f) => {
    const [a, b, c] = [vv[f.i], vv[f.j], vv[f.k]];
    const n = norm(add(add(a, b), c));
    const pp = [p2(a), p2(b), p2(c)],
      m = [
        (pp[0][0] + pp[1][0] + pp[2][0]) / 3,
        (pp[0][1] + pp[1][1] + pp[2][1]) / 3,
      ];
    const l = Math.max(0, n[0] * -0.45 + n[1] * 0.6 + n[2] * 0.74);
    const rgb = [14 + 37 * l, 35 + 56 * l, 39 + 53 * l].map(Math.round);
    // Face inscriptions are projected onto the facet, including foreshortening.
    // Choose a front-readable stable edge axis in the rest pose.
    const rv = [view[f.i], view[f.j], view[f.k]];
    let xx = norm(sub(rv[1], rv[0]));
    let yy = norm(cross(norm(add(add(rv[0], rv[1]), rv[2])), xx));
    if (xx[0] < 0) {
      xx = [-xx[0], -xx[1], -xx[2]];
      yy = [-yy[0], -yy[1], -yy[2]];
    }
    const rx = rotate(xx, ax, ay, az),
      ry = rotate(yy, ax, ay, az);
    return {
      visible: n[2] > 0.0001,
      points: points(pp),
      line: points(
        pp.map((q) => [
          m[0] + (q[0] - m[0]) * 0.78,
          m[1] + (q[1] - m[1]) * 0.78,
        ])
      ),
      color: `rgb(${rgb})`,
      transform: `matrix(${rx[0]} ${-rx[1]} ${-ry[0]} ${ry[1]} ${m[0]} ${m[1]})`,
    };
  });
}
const REST = frameAt(-0.075, 0.07, -0.09),
  UNROLLED = frameAt(-0.8, 1.77, 0.22),
  DURATION = 3500;
/** The story's deliberately lucky roll runs once on every scene entry. */
export function LuckyDie({ onReady, effect }: Pick<GateProps, 'onReady' | 'effect'>) {
  const [won, setWon] = useState(false);
  const finished = useRef(false),
    sounding = useRef(false),
    nodes = useRef<(SVGGElement | null)[]>([]),
    body = useRef<SVGGElement>(null),
    shadow = useRef<SVGEllipseElement>(null);
  const cb = useRef({ onReady, effect });
  useLayoutEffect(() => {
    cb.current = { onReady, effect };
  }, [onReady, effect]);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (finished.current) return;
    let anim: number | undefined;
    const paint = (frames: typeof REST, dx = 0, dy = 0) => {
      for (let i = 0; i < frames.length; i++) {
        const node = nodes.current[i];
        if (!node) continue;
        const f = frames[i];
        node.style.display = f.visible ? '' : 'none';
        if (!f.visible) continue;
        const [poly, liner, label] = Array.from(node.children);
        poly.setAttribute('points', f.points);
        poly.setAttribute('fill', f.color);
        liner.setAttribute('points', f.line);
        label.setAttribute('transform', f.transform);
      }
      body.current?.setAttribute('transform', `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`);
      shadow.current?.setAttribute('rx', String(36 + Math.max(0, -dy) * 0.2));
      shadow.current?.setAttribute('opacity', String(0.54 - Math.max(0, -dy) * 0.008));
    };
    const settle = () => {
      if (finished.current) return;
      finished.current = true;
      paint(REST);
      setWon(true);
      cb.current.effect?.('magic');
      cb.current.onReady?.();
    };
    const start = performance.now();
    if (!reduced && !sounding.current) {
      sounding.current = true;
      cb.current.effect?.('dice');
    }
    const update = (t: number) => {
      const p = Math.min(1, (t - start) / DURATION);
      if (reduced || p >= 1) { settle(); return; }
      const rev = (1 - p) * (1 - p);
      let lift = 0;
      if (p < 0.56) lift = 31 * Math.sin((Math.PI * p) / 0.56);
      else if (p < 0.82) lift = 10 * Math.sin((Math.PI * (p - 0.56)) / 0.26);
      else lift = 2.7 * Math.sin((Math.PI * (p - 0.82)) / 0.18);
      paint(
        frameAt(
          -0.075 - rev * (Math.PI * 4 + 0.725),
          0.07 + rev * (Math.PI * 6 + 1.7),
          -0.09 + 0.31 * rev + Math.sin(Math.PI * p) * 0.42
        ),
        Math.sin(Math.PI * p * 2) * 8 * (1 - p),
        -lift
      );
      anim = requestAnimationFrame(update);
    };
    // Reduced motion settles on the next paint without spinning or artificial delay.
    anim = requestAnimationFrame(update);
    return () => { if (anim !== undefined) cancelAnimationFrame(anim); };
  }, [reduced]);
  return (
    <div className={'gc-art gc-die' + (won ? ' gc-die--won' : '')}>
      <div className="gc-die__stage" role="img" aria-label={won ? text.resultTitle : text.rollingAction} aria-busy={!won}>
        <svg
          viewBox="0 -22 320 179"
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
          <ellipse
            ref={shadow}
            cx="160"
            cy="142"
            rx="36"
            ry="5"
            fill="#100d0b"
            opacity=".54"
          />
          <g ref={body}>
            {(won ? REST : UNROLLED).map((f, i) => (
              <g
                ref={(el) => {
                  nodes.current[i] = el;
                }}
                key={i}
                style={{ display: f.visible ? '' : 'none' }}
              >
                <polygon
                  points={f.points}
                  fill={f.color}
                  stroke="#c4a26b"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <polygon
                  points={f.line}
                  fill="none"
                  stroke="#ad996e"
                  opacity=".82"
                  strokeWidth=".52"
                />
                <text
                  transform={f.transform}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#f3dfb2"
                  fontSize="16"
                  fontFamily="Georgia, serif"
                >
                  {faces[i].number}
                </text>
              </g>
            ))}
          </g>
        </svg>
      </div>
      {won && (
        <div className="gc-die__result" role="status">
          <strong>{text.resultTitle}</strong>
          <p>{text.resultDescription}</p>
        </div>
      )}
    </div>
  );
}
