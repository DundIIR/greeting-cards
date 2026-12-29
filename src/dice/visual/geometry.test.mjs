import test from "node:test";
import assert from "node:assert/strict";
import {
  geometry,
  restPose,
  displayedValue,
  poseAt,
  rethrowPose,
  dot,
  len,
  minus,
  apply,
  cross,
} from "./geometry.ts";

const cases = {
  d4: [4, 6, 4, 3],
  d6: [8, 12, 6, 4],
  d8: [6, 12, 8, 3],
  d10: [12, 20, 10, 4],
  percent: [12, 20, 10, 4],
  d12: [20, 30, 12, 5],
  d20: [12, 30, 20, 3],
};
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);
for (const [kind, [v, e, f, arity]] of Object.entries(cases)) {
  test(
    kind +
      ": closed convex solid with correct topology and planar non-crossing polygons",
    () => {
      const s = geometry(kind),
        edges = new Map();
      assert.equal(s.vertices.length, v);
      assert.equal(s.facets.length, f);
      for (const face of s.facets) {
        assert.equal(face.ids.length, arity);
        close(len(face.normal), 1);
        close(dot(face.x, face.y), 0);
        assert.ok(face.radius > 0);
        assert.ok(dot(cross(face.x, face.y), face.normal) > 0.999);
        for (const [j, id] of face.ids.entries()) {
          close(dot(minus(s.vertices[id], face.center), face.normal), 0);
          const b = face.ids[(j + 1) % arity],
            c = face.ids[(j + 2) % arity],
            key = [id, b].sort((a, b) => a - b).join("/");
          edges.set(key, (edges.get(key) ?? 0) + 1);
          assert.ok(
            dot(
              cross(
                minus(s.vertices[b], s.vertices[id]),
                minus(s.vertices[c], s.vertices[b]),
              ),
              face.normal,
            ) > 0,
          );
        }
      }
      assert.equal(edges.size, e);
      assert.ok([...edges.values()].every((n) => n === 2));
      assert.equal(v - e + f, 2);
    },
  );
  test(
    kind +
      ": all bound outcomes settle on the actual readable facet / D4 vertex",
    () => {
      const g = geometry(kind);
      const values = Array.from({ length: f }, (_, i) =>
        kind === "d10" ? i : kind === "percent" ? i * 10 : i + 1,
      );
      if (kind !== "d4")
        assert.deepEqual(
          g.facets.map((f) => f.value).sort((a, b) => a - b),
          values,
        );
      for (const value of values) {
        const pose = restPose(kind, value);
        assert.equal(displayedValue(kind, pose), value);
        if (kind === "d4") {
          // Three repeated vertex labels surround the highest corner of a resting tetrahedron.
          assert.equal(
            g.facets.filter((f) => f.ids.includes(value - 1)).length,
            3,
          );
          assert.ok(apply(pose, g.vertices[value - 1])[1] > 0.8);
        }
        for (const seed of [0, 1, 7, 77, 997]) {
          const end = poseAt(kind, value, 1, seed),
            late = poseAt(kind, value, 0.995, seed);
          assert.deepEqual(end.pose, pose);
          assert.equal(end.lift, 0);
          assert.equal(end.dx, 0);
          assert.equal(displayedValue(kind, late.pose), value);
          for (const t of [0, 0.12, 0.43, 0.7, 0.9]) {
            const { pose: rot, lift } = poseAt(kind, value, t, seed);
            assert.ok(lift >= 0);
            close(len(rot[0]), 1);
            close(len(rot[1]), 1);
            close(dot(rot[0], rot[2]), 0);
          }
        }
      }
    },
  );
}

for (const [kind, [, , count]] of Object.entries(cases)) {
  test(
    kind +
      ": arbitrary repeated pushes preserve pose continuity and settle only on the chosen outcome",
    () => {
      for (let n = 0; n < count; n++) {
        const value = kind === "d10" ? n : kind === "percent" ? 10 * n : n + 1;
        const seed = n * 19 + 3;
        let prior = poseAt(kind, value, 0.39, seed);
        for (let j = 0; j < 40; j++) {
          assert.strictEqual(rethrowPose(kind, value, 0, seed, prior), prior);
          const first = rethrowPose(kind, value, 1e-8, seed, prior);
          for (let r = 0; r < 3; r++)
            for (let c = 0; c < 3; c++)
              close(first.pose[r][c], prior.pose[r][c]);
          assert.ok(Math.abs(first.lift - prior.lift) < 1e-5);
          assert.ok(Math.abs(first.dx - prior.dx) < 1e-5);
          const target = rethrowPose(kind, value, 1, seed, prior);
          assert.deepEqual(target.pose, restPose(kind, value));
          assert.equal(target.lift, 0);
          assert.equal(target.dx, 0);
          assert.equal(displayedValue(kind, target.pose), value);
          const moved = rethrowPose(
            kind,
            value,
            0.15 + (j % 8) * 0.03,
            seed,
            prior,
          );
          assert.notDeepEqual(moved.pose, prior.pose);
          assert.ok(
            moved.lift >= 0 &&
              moved.lift <= 0.36 &&
              Math.abs(moved.dx) <= 0.22 + 1e-9,
          );
          prior = moved;
        }
      }
    },
  );
}

for (const [kind, [, , count]] of Object.entries(cases)) {
  test(
    kind +
      ": every source→destination face transition preserves the absolute rendered pose",
    () => {
      const values = Array.from({ length: count }, (_, i) =>
        kind === "d10" ? i : kind === "percent" ? i * 10 : i + 1,
      );
      for (const oldFace of values)
        for (const newFace of values) {
          const seed = 17 + oldFace;
          for (const previousT of [0, 0.16, 0.58, 0.89, 1]) {
            const previous = poseAt(kind, oldFace, previousT, seed);
            const first = rethrowPose(kind, newFace, 0, seed, previous);
            assert.strictEqual(first, previous);
            const near = rethrowPose(kind, newFace, 1e-8, seed, previous);
            for (let r = 0; r < 3; r++)
              for (let c = 0; c < 3; c++)
                close(near.pose[r][c], previous.pose[r][c]);
            assert.ok(Math.abs(near.lift - previous.lift) < 1e-5);
            assert.ok(Math.abs(near.dx - previous.dx) < 1e-5);
            const last = rethrowPose(kind, newFace, 1, seed, previous);
            assert.deepEqual(last.pose, restPose(kind, newFace));
            assert.equal(displayedValue(kind, last.pose), newFace);
          }
        }
    },
  );
}
