import {
  type Field,
  type Surface,
  type Triangle,
  type Vertex,
  dot,
  sub,
  unit,
} from "./surface.ts";

/*
 * The clothes of a cyclist, cut in the surface of the body at rest: they move as
 * the skin does, so that it never comes through them. Axes of MHR, cm.
 */

export interface Layer {
  name: string;
  triangles: Triangle[];
}

const { max, min, exp, abs } = Math;
const smooth = (a: number, b: number, v: number) => {
  const t = min(1, max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* Lines of the body at rest: the arms hang, away from the trunk */
const SHOULDER = [17.6, 141.9, -3.2];
const ELBOW = [34.8, 122.9, -1.9];
const ARM = unit(sub(ELBOW, SHOULDER));
/** Along the upper arm, from the shoulder; the trunk is before it */
const alongArm = ([x, y, z]: number[]) =>
  dot(sub([abs(x), y, z], SHOULDER), ARM);
/** The trunk and the legs are far from the line of the arm */
function onArm(p: number[]): boolean {
  const along = alongArm(p);
  if (along < 3) return false;
  const d = sub([abs(p[0]), p[1], p[2]], SHOULDER);
  return (
    abs(p[0]) > 30 || Math.hypot(...d.map((v, i) => v - along * ARM[i])) < 8.5
  );
}

/* Edges, positive outside of the garment */
const collar: Field = ({ p: [, y, z] }) => y - 151.2 + 0.36 * (z + 2);
/** As wide on the flat of the shoulders as on the front and on the nape */
const collarSeam: Field = (v) =>
  collar(v) + 2.6 - 1.9 * smooth(4, 8.5, abs(v.p[0]));
const sleeve: Field = ({ p }) => (onArm(p) ? alongArm(p) - 17.5 : -5);
const cuff: Field = ({ p }) => (onArm(p) ? alongArm(p) - 14.6 : -5);
/** Longer behind, as on a bike */
const hem: Field = ({ p: [, y, z] }) => 95.5 + 0.18 * z - y;
/** The shorts go up under the jersey, away from the hands */
const waist: Field = (v) => (abs(v.p[0]) > 32 ? 5 : -2.5 - hem(v));
const leg: Field = ({ p: [, y] }) => 58.5 - y;
const gripper: Field = ({ p: [, y] }) => 63 - y;
const sock: Field = ({ p: [, y] }) => y - 25;
const sockBand: Field = ({ p: [, y] }) => y - 22.5;
/** Around the chest */
const bandTop: Field = ({ p }) => (onArm(p) ? 5 : p[1] - 126.5);
const bandLow: Field = ({ p }) => (onArm(p) ? 5 : 122.5 - p[1]);
/** Half width of the zip, on the front only */
const zip: Field = ({ p: [x, y, z] }) =>
  z > 0 && y > 90 && y < 149 ? abs(x) - 0.42 : 5;

const EDGES = [
  collar,
  collarSeam,
  sleeve,
  cuff,
  hem,
  waist,
  leg,
  gripper,
  sock,
].concat([sockBand, bandTop, bandLow, zip]);

/** Three pockets on the lower back: how much they stand out, cm */
function pockets([x, y, z]: number[]): number {
  if (z > -4) return 0;
  const w = abs(x);
  const height = smooth(95.5, 98, y) * (1 - smooth(111.6, 112.4, y));
  const seams = 1 - 0.8 * exp(-(((w - 4.4) / 0.55) ** 2));
  return 0.75 * height * (1 - smooth(9.6, 12, w)) * seams;
}

type Cloth = "jersey" | "shorts" | "sock";
/** How far from the skin, cm */
const THICK: Record<Cloth, number> = { jersey: 0.24, shorts: 0.15, sock: 0.15 };
/** How far a stretched cloth goes over the hollows of the body: turns */
const STRETCH: Record<Cloth, number> = { jersey: 26, shorts: 14, sock: 4 };
/** Skin and shorts go on under what covers them, cm */
const UNDER = 1.2;

/** The legs stop above the ankles: they go on into the shoes, cm */
function lengthen(vertices: Vertex[], triangles: Triangle[]): void {
  const sides = new Set(
    triangles.flatMap(([a, b, c]) => [`${a} ${b}`, `${b} ${c}`, `${c} ${a}`]),
  );
  const rim = [...sides]
    .map((side) => side.split(" ").map(Number))
    .filter(([a, b]) => !sides.has(`${b} ${a}`) && vertices[a].p[1] < 20);
  for (const depth of [2.5, 5.5]) {
    const next = new Map<number, number>();
    const under = (i: number) => {
      if (!next.has(i)) {
        const { p, ...rest } = vertices[i];
        const drawn = { ...rest, p: [p[0], p[1] - depth, p[2] + 0.12 * depth] };
        next.set(i, vertices.push(drawn) - 1);
      }
      return next.get(i)!;
    };
    for (const side of rim) {
      const [a, b] = side;
      triangles.push([b, a, under(a)], [b, under(a), under(b)]);
      side.splice(0, 2, under(a), under(b));
    }
  }
}

/**
 * The thigh comes close to the belly at each turn of the pedals: around the
 * groin, the joints share the flesh and the cloth more softly, without a fold
 * which would go through the hem
 */
function soften({ vertices, triangles }: Surface): void {
  const near = vertices.map(() => new Set<number>());
  for (const [a, b, c] of triangles) {
    near[a].add(b).add(c);
    near[b].add(c).add(a);
    near[c].add(a).add(b);
  }
  const share = vertices.map(({ p: [x, y] }) =>
    abs(x) > 30 ? 0 : smooth(78, 88, y) * (1 - smooth(104, 114, y)),
  );
  for (let turn = 0; turn < 30; turn++) {
    const next = vertices.map(({ w, b }, i) => {
      if (!share[i]) return null;
      const by = (0.6 * share[i]) / near[i].size;
      const joints = new Map<number, number>();
      const shift = b.map((v) => v * (1 - 0.6 * share[i]));
      for (const [j, v] of w) joints.set(j, v * (1 - 0.6 * share[i]));
      for (const k of near[i]) {
        for (const [j, v] of vertices[k].w)
          joints.set(j, (joints.get(j) ?? 0) + by * v);
        vertices[k].b.forEach((v, q) => (shift[q] += by * v));
      }
      return { w: joints, b: shift };
    });
    next.forEach((n, i) => n && Object.assign(vertices[i], n));
  }
}

export function dress(body: Surface): { vertices: Vertex[]; layers: Layer[] } {
  // Small enough triangles for the folds of the cloth, more in the pockets
  const longest = ([, y, z]: number[]) =>
    y > 94 && y < 114 && z < -4 ? 0.95 : 1.6;
  for (let turn = 0; turn < 2; turn++) body.refine(longest);
  soften(body);
  body.normals().forEach((n, i) => (body.vertices[i].n = n));
  for (const edge of EDGES) body.cut(edge);

  const { vertices, triangles } = body;
  lengthen(vertices, triangles);
  const middle = (t: Triangle, field: Field) =>
    field({
      ...vertices[t[0]],
      p: [0, 1, 2].map(
        (c) => t.reduce((sum, i) => sum + vertices[i].p[c], 0) / 3,
      ),
    });
  const out: Vertex[] = [];
  const layers = new Map<string, Triangle[]>();
  const add = (name: string, t: Triangle) => {
    if (!layers.has(name)) layers.set(name, []);
    layers.get(name)!.push(t);
  };

  /** Copies the triangles of a garment out of the skin, with its thickness */
  const sew = (
    cloth: Cloth,
    inside: (t: Triangle) => boolean,
    nameOf: (t: Triangle) => string,
  ) => {
    const own = triangles.filter((t) => inside(t));
    const used = [...new Set(own.flat())];
    const near = new Map<number, Set<number>>(used.map((i) => [i, new Set()]));
    const sides = new Map<string, number>();
    for (const [a, b, c] of own) {
      for (const [p, q] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        near.get(p)!.add(q);
        near.get(q)!.add(p);
        sides.set(`${p} ${q}`, (sides.get(`${p} ${q}`) ?? 0) + 1);
      }
    }
    const rim = own.flatMap(([a, b, c]) =>
      [
        [a, b],
        [b, c],
        [c, a],
      ].filter(([p, q]) => !sides.has(`${q} ${p}`)),
    );
    const onRim = new Set(rim.flat());
    // The cloth is pulled straight, then pushed out of the body where it is in
    const flat = new Map(used.map((i) => [i, vertices[i].p]));
    const shift = new Map(used.map((i) => [i, vertices[i].b]));
    for (let turn = 0; turn < STRETCH[cloth]; turn++) {
      const last = new Map(flat);
      const lastShift = new Map(shift);
      for (const i of used) {
        // An edge is only pulled along itself
        const edge = onRim.has(i);
        const around = [...near.get(i)!].filter((j) => !edge || onRim.has(j));
        const p = [0, 1, 2].map(
          (c) =>
            around.reduce((sum, j) => sum + last.get(j)![c], 0) / around.length,
        );
        flat.set(
          i,
          last.get(i)!.map((v, c) => v + 0.5 * (p[c] - v)),
        );
        // The moves of the flesh are almost kept, or it would come through
        if (edge || turn > 3) continue;
        const b = new Float32Array(lastShift.get(i)!.length);
        for (const j of around) {
          const s = lastShift.get(j)!;
          for (let k = 0; k < b.length; k++)
            b[k] += (0.5 * s[k]) / around.length;
        }
        lastShift.get(i)!.forEach((v, k) => (b[k] += 0.5 * v));
        shift.set(i, b);
      }
    }
    const number = new Map<number, number>();
    const put = (v: Vertex) => out.push(v) - 1;
    for (const i of used) {
      const v = vertices[i];
      const { n } = v;
      // Shorts are close to the skin where the hem of the jersey lies on them
      const free = cloth === "shorts" ? smooth(0, 3, hem(v)) : 1;
      const hollow = free * max(0, dot(sub(flat.get(i)!, v.p), n));
      // Away from the jersey which covers it: no skin is left there
      const under = cloth === "shorts" ? smooth(-0.5, 0.9, -hem(v)) : 0;
      const high =
        (THICK[cloth] + hollow) * (1 - under) -
        0.6 * under +
        (cloth === "jersey" ? pockets(v.p) : 0);
      number.set(
        i,
        put({
          ...v,
          b: free < 1 ? v.b : shift.get(i)!,
          p: v.p.map((x, c) => x + n[c] * high),
        }),
      );
    }
    // The hem goes back to the skin
    const folded = new Map<number, number>();
    /** The edge again, so that the fold is lit apart from the cloth */
    const edge = new Map<number, number>();
    for (const i of onRim) {
      edge.set(i, put(out[number.get(i)!]));
      const v = vertices[i];
      folded.set(i, put({ ...v, p: v.p.map((x, c) => x - 0.1 * v.n[c]) }));
    }
    const names = new Map<string, string>();
    for (const t of own) {
      const name = nameOf(t);
      add(name, t.map((i) => number.get(i)!) as Triangle);
      for (const [p, q] of [
        [t[0], t[1]],
        [t[1], t[2]],
        [t[2], t[0]],
      ]) {
        names.set(`${p} ${q}`, name);
      }
    }
    for (const [p, q] of rim) {
      const name = names.get(`${p} ${q}`)!;
      const [a, b] = [edge.get(p)!, edge.get(q)!];
      const [c, d] = [folded.get(q)!, folded.get(p)!];
      add(name, [b, a, d]);
      add(name, [b, d, c]);
    }
  };

  const jersey = (t: Triangle, by = 0) =>
    [collar, sleeve, hem].every((edge) => middle(t, edge) < -by);
  const shorts = (t: Triangle, by = 0) =>
    middle(t, leg) < -by && middle(t, waist) < 0;
  const socks = (t: Triangle, by = 0) => middle(t, sock) < -by;

  sew("jersey", jersey, (t) => {
    if (middle(t, zip) < 0) return "zip";
    const band = middle(t, bandTop) < 0 && middle(t, bandLow) < 0;
    const trim = middle(t, cuff) > 0 || middle(t, collarSeam) > 0;
    return band || trim ? "band" : "jersey";
  });
  sew("shorts", shorts, (t) => (middle(t, gripper) > 0 ? "band" : "shorts"));
  sew("sock", socks, (t) => (middle(t, sockBand) > 0 ? "band" : "sock"));

  const number = new Map<number, number>();
  for (const t of triangles) {
    if (jersey(t, UNDER) || shorts(t, UNDER) || socks(t, UNDER)) continue;
    // Between both garments, there is no skin to see
    if (middle(t, (v) => max(abs(hem(v)) - 8, abs(v.p[0]) - 26)) < 0) continue;
    add(
      "skin",
      t.map((i) => {
        if (!number.has(i)) number.set(i, out.push(vertices[i]) - 1);
        return number.get(i)!;
      }) as Triangle,
    );
  }
  return {
    vertices: out,
    layers: [...layers].map(([name, triangles]) => ({ name, triangles })),
  };
}
