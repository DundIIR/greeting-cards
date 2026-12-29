import type { DieKind } from "../model";
import { formatFace } from "../model";
import {
  apply,
  cross,
  dot,
  geometry,
  minus,
  plus,
  poseAt,
  times,
  unit,
} from "./geometry";
import type { Vec, Mat, ThrowPose } from "./geometry";

type Paint = { stone: Vec; flash: Vec; ink: string; line: string };
const gems: Record<DieKind, Paint> = {
  d4: {
    stone: [129, 19, 44],
    flash: [245, 101, 108],
    ink: "#ffdd97",
    line: "#d99566",
  },
  d6: {
    stone: [24, 62, 132],
    flash: [105, 166, 224],
    ink: "#ffe3a2",
    line: "#bfaa78",
  },
  d8: {
    stone: [13, 99, 76],
    flash: [114, 213, 147],
    ink: "#ffdfa0",
    line: "#dbba77",
  },
  d10: {
    stone: [92, 47, 130],
    flash: [194, 135, 222],
    ink: "#ffdf9a",
    line: "#c7a6bb",
  },
  percent: {
    stone: [157, 178, 192],
    flash: [242, 251, 255],
    ink: "#1b3042",
    line: "#bddcec",
  },
  d12: {
    stone: [176, 88, 18],
    flash: [255, 187, 74],
    ink: "#fff1b1",
    line: "#e7ae56",
  },
  d20: {
    stone: [39, 39, 42],
    flash: [129, 126, 126],
    ink: "#ffe0a2",
    line: "#a38b67",
  },
};
const mix = (a: Vec, b: Vec, t: number) =>
  a.map((v, i) =>
    Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, t))),
  ) as Vec;
const rgb = (v: Vec) => "rgb(" + v.join(",") + ")";
const lamp = unit([-0.58, 0.66, 1]),
  specular = unit([-0.3, 0.48, 1]);
type XY = [number, number];
function path(c: CanvasRenderingContext2D, points: XY[], round: number) {
  // Arcs are cut only a tiny fraction into the real facet. The mesh remains exact.
  c.beginPath();
  const next = (a: XY, b: XY): XY => [
    a[0] + (b[0] - a[0]) * round,
    a[1] + (b[1] - a[1]) * round,
  ];
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length],
      p = points[(i + points.length - 1) % points.length];
    const start = next(a, p),
      end = next(a, b);
    if (!i) c.moveTo(...start);
    else c.lineTo(...start);
    c.quadraticCurveTo(...a, ...end);
  }
  c.closePath();
}
const xy = (v: Vec): XY => [v[0], -v[1]];
function glyph(
  c: CanvasRenderingContext2D,
  pose: Mat,
  at: Vec,
  x: Vec,
  y: Vec,
  size: number,
  val: string,
  g: Paint,
  nz: number,
) {
  const center = apply(pose, at),
    ax = apply(pose, x),
    ay = apply(pose, y);
  c.save();
  c.transform(
    ax[0] * size,
    -ax[1] * size,
    -ay[0] * size,
    ay[1] * size,
    center[0],
    -center[1],
  );
  // Use native 64px hinting with geometric transforms (sub-pixel font sizes vary on Safari).
  c.scale(1 / 64, 1 / 64);
  c.font = '600 64px Georgia, "Times New Roman", serif';
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.globalAlpha = Math.min(1, 0.51 + nz * 0.54);
  c.lineJoin = "round";
  c.lineWidth = 2.6;
  c.strokeStyle = g.ink === "#1b3042" ? "#f5f2df" : "#261910";
  c.strokeText(val, 0, 3);
  c.fillStyle = g.ink;
  c.fillText(val, 0, 2);
  if (val === "6" || val === "9") {
    c.fillRect(-6, 29, 12, 2.4);
  }
  c.restore();
}
export function paintDie(
  c: CanvasRenderingContext2D,
  kind: DieKind,
  value: number,
  t: number,
  seed: number,
  sample?: ThrowPose,
) {
  const w = c.canvas.width,
    h = c.canvas.height;
  if (!w || !h) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, w, h);
  const { pose, lift, dx } = sample ?? poseAt(kind, value, t, seed),
    g = geometry(kind),
    gem = gems[kind];
  const vv = g.vertices.map((v) => apply(pose, v)),
    radius = Math.min(w, h) * (0.432 + (kind === "d20" ? 0.024 : 0));
  const baseline = h * 0.533,
    ground = baseline + Math.max(...vv.map((v) => -v[1])) * radius;
  // Keep every vertex in frame at the apex, not merely the origin of the object.
  // Small mobile canvases skip microscopic reflections while the object is tumbling.
  const lowDetail = t < 0.98 && Math.min(w, h) <= 216;
  const inset = Math.min(w, h) * 0.012;
  const maxY = Math.max(...vv.map((v) => v[1]));
  const cy = Math.max(maxY * radius + inset, baseline - lift * radius);
  const cx = Math.max(
    inset - Math.min(...vv.map((v) => v[0])) * radius,
    Math.min(
      w - inset - Math.max(...vv.map((v) => v[0])) * radius,
      w * 0.5 + dx * radius,
    ),
  );
  // Broad contact shadow and tight core; both soften as the die leaves the felt.
  c.save();
  c.translate(cx, ground + radius * 0.035);
  c.scale(radius * (0.79 + 0.1 * lift), radius * (0.12 + 0.09 * lift));
  const shade = c.createRadialGradient(0, 0, 0.01, 0, 0, 1);
  shade.addColorStop(0, "rgba(9,8,7," + (0.58 - lift * 0.65) + ")");
  shade.addColorStop(0.52, "rgba(11,10,6,.22)");
  shade.addColorStop(1, "rgba(10,9,5,0)");
  c.fillStyle = shade;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
  c.save();
  c.translate(cx, cy);
  c.scale(radius, radius);
  const front = g.facets
    .map((f, i) => ({ f, i, n: apply(pose, f.normal) }))
    .filter(({ n }) => n[2] > 0.004)
    .sort((a, b) => a.n[2] - b.n[2]);
  for (const { f, i, n } of front) {
    const pts = f.ids.map((id) => xy(vv[id])),
      ctr = xy(apply(pose, f.center)),
      hue = ((i * 17) % 7) / 95;
    const light = Math.max(0, dot(n, lamp)),
      glint = Math.max(0, dot(n, specular)) ** 12;
    const base = mix(times(gem.stone, 0.13), gem.stone, 0.13 + light * 0.92);
    // Warm upper-left key, cool bounce, polished sliver around the silhouette.
    const grad = c.createLinearGradient(
      ctr[0] - 0.67,
      ctr[1] - 0.65,
      ctr[0] + 0.56,
      ctr[1] + 0.65,
    );
    grad.addColorStop(0, rgb(mix(base, gem.flash, 0.25 + glint * 0.49 + hue)));
    grad.addColorStop(0.41, rgb(mix(base, gem.flash, 0.065 + glint * 0.24)));
    grad.addColorStop(
      1,
      rgb(mix(base, [14, 12, 23], kind === "percent" ? 0.21 : 0.5)),
    );
    path(c, pts, 0.038);
    c.fillStyle = grad;
    c.fill();
    c.strokeStyle = rgb(mix(base, gem.flash, 0.11));
    c.lineWidth = 0.014;
    c.stroke();
    if (!lowDetail) {
      c.save();
      c.clip();
      // Inclusions are fixed to the stone in face space, never animated noise.
      const bx = apply(pose, f.x),
        by = apply(pose, f.y),
        r = f.radius;
      c.transform(bx[0] * r, -bx[1] * r, -by[0] * r, by[1] * r, ...ctr);
      c.lineCap = "round";
      const flip = i % 2 ? -1 : 1;
      // Light transmitted through colored stone gathers at the opposite bevel; the
      // exposed polished face reflects an elongated warm window as the die turns.
      if (kind !== "d20") {
        const depth = c.createRadialGradient(0.3, 0.9, 0.05, 0.3, 0.9, 1.55);
        const transmitted = gem.flash.join(",");
        depth.addColorStop(
          0,
          "rgba(" +
            transmitted +
            "," +
            (kind === "percent" ? 0.57 : 0.42) +
            ")",
        );
        depth.addColorStop(0.63, "rgba(" + transmitted + ",.05)");
        depth.addColorStop(1, "rgba(" + transmitted + ",0)");
        c.fillStyle = depth;
        c.fillRect(-3, -3, 6, 6);
      }
      const reflection = c.createLinearGradient(-1.05, -1.02, 1.45, 0.42);
      const strength =
        (kind === "d20" ? 0.65 : 0.47) *
        (0.18 + 0.82 * Math.max(0, dot(n, specular)) ** 4);
      reflection.addColorStop(0, "rgba(255,244,218,0)");
      reflection.addColorStop(0.23, "rgba(255,244,218,0)");
      reflection.addColorStop(0.34, "rgba(255,244,218," + strength + ")");
      reflection.addColorStop(0.4, "rgba(255,248,232," + strength * 0.48 + ")");
      reflection.addColorStop(
        0.435,
        "rgba(255,244,218," + strength * 0.06 + ")",
      );
      reflection.addColorStop(0.61, "rgba(255,244,218,0)");
      c.fillStyle = reflection;
      c.fillRect(-3, -3, 6, 6);
      if (kind === "d20") {
        c.strokeStyle = "rgba(204,166,106,.44)";
        c.lineWidth = 0.024;
        c.beginPath();
        c.moveTo(-2, flip * 0.76);
        c.lineTo(-0.83, flip * 0.54);
        c.lineTo(-0.58, flip * 0.78);
        c.lineTo(-0.28, flip * 0.74);
        c.lineTo(0.11, flip * 1.1);
        c.lineTo(0.67, flip * 1.28);
        c.stroke();
        c.strokeStyle = "rgba(232,206,142,.24)";
        c.lineWidth = 0.012;
        c.beginPath();
        c.moveTo(-0.58, flip * 0.78);
        c.lineTo(-0.5, flip * 1.05);
        c.lineTo(-0.27, flip * 1.27);
        c.stroke();
      } else {
        c.beginPath();
        c.moveTo(-1.9, -0.85 * flip);
        c.bezierCurveTo(
          -0.72,
          -0.09 * flip,
          -0.15,
          -1.47 * flip,
          1.6,
          -0.52 * flip,
        );
        c.bezierCurveTo(
          0.47,
          -1.09 * flip,
          -0.6,
          -0.2 * flip,
          -1.9,
          -0.58 * flip,
        );
        c.fillStyle =
          kind === "percent"
            ? "rgba(234,250,255,.30)"
            : "rgba(255,230,174,.105)";
        c.fill();
        if (kind === "d12" || kind === "d8") {
          c.fillStyle =
            kind === "d12" ? "rgba(255,218,122,.61)" : "rgba(193,255,200,.29)";
          for (let k = 0; k < 8; k++) {
            const a = (k * 2.39 + i) * flip,
              rr = 0.75 + (k % 4) * 0.17,
              px = Math.cos(a) * rr,
              py = Math.sin(a) * rr;
            c.beginPath();
            c.ellipse(
              px,
              py,
              0.012 + (k % 3) * 0.008,
              0.038,
              a,
              0,
              Math.PI * 2,
            );
            c.fill();
          }
        }
      }
      c.restore();
    }
    // Narrow, unevenly illuminated bevel catches light without a thick wireframe.
    path(c, pts, 0.038);
    c.strokeStyle = gem.line;
    c.globalAlpha = 0.24 + light * 0.29;
    c.lineWidth = 0.014;
    c.stroke();
    c.globalAlpha = 1;
    if (!lowDetail)
      for (let k = 0; k < pts.length; k++) {
        const a = pts[k],
          b = pts[(k + 1) % pts.length],
          dx = b[0] - a[0],
          dy = b[1] - a[1];
        if ((dx * 0.28 + dy * 0.7) / Math.hypot(dx, dy) < 0.26) continue;
        c.beginPath();
        c.moveTo(a[0] + dx * 0.08, a[1] + dy * 0.08);
        c.lineTo(a[0] + dx * 0.91, a[1] + dy * 0.91);
        c.lineWidth = 0.009;
        c.strokeStyle = "rgba(255,235,191," + (0.25 + glint * 0.32) + ")";
        c.stroke();
      }
    // Interrupted hand-polished chamfer, subtly catching the light on the two leading edges.
    if (!lowDetail && light > 0.45) {
      c.save();
      path(c, pts, 0.038);
      c.clip();
      c.lineWidth = 0.032;
      const rim = c.createLinearGradient(
        ctr[0] - 0.55,
        ctr[1] - 0.5,
        ctr[0] + 0.5,
        ctr[1] + 0.5,
      );
      rim.addColorStop(0, "rgba(255,238,202,.65)");
      rim.addColorStop(0.47, "rgba(250,229,190,.11)");
      rim.addColorStop(1, "rgba(210,186,154,0)");
      c.strokeStyle = rim;
      c.stroke();
      c.restore();
    }
    if (n[2] < (lowDetail ? 0.23 : 0.085)) continue;
    if (kind === "d4") {
      for (const id of f.ids) {
        const y = unit(minus(g.vertices[id], f.center)),
          x = unit(cross(y, f.normal)),
          pos = plus(f.center, times(minus(g.vertices[id], f.center), 0.46));
        glyph(c, pose, pos, x, y, f.radius * 0.76, String(id + 1), gem, n[2]);
      }
    } else {
      const lab = formatFace(kind, f.value);
      glyph(
        c,
        pose,
        f.center,
        f.x,
        f.y,
        (lab.length > 1 ? 1.12 : 1.5) * f.radius,
        lab,
        gem,
        n[2],
      );
    }
  }
  c.restore();
}
