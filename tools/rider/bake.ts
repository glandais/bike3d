/*
 * Makes src/bike/rider/mhr/rider.bin, the rider in its clothes, from the files
 * of Human Lab: node tools/rider/bake.ts <folder of humanLab>
 *
 * Human Lab, https://github.com/ndr3svt/humanLab, is under Apache 2.0, as MHR,
 * its body model, by Meta. Its muscles and bones, which are under CC BY-SA, are
 * not used.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { Correctives } from "../../src/bike/rider/mhr/correctives.ts";
import { Mover } from "../../src/bike/rider/mhr/drive.ts";
import { HOLDERS } from "../../src/bike/rider/mhr/model.ts";
import { pack } from "../../src/bike/rider/mhr/pack.ts";
import { Rig, type RigData } from "../../src/bike/rider/mhr/rig.ts";
import { dress } from "./clothes.ts";
import { growHair, holdSkull, isFace } from "./hair.ts";
import { samplePoses } from "./poses.ts";
import { Surface, type Triangle, type Vertex } from "./surface.ts";

const folder = `${process.argv[2]}/site/data/`;
const OUT = new URL("../../src/bike/rider/mhr/rider.bin", import.meta.url);

/** Finest move of a shape, cm */
const FINE = 0.004;
/** Shapes of the correctives which are kept */
const SHAPES = 20;
/**
 * The person, invented by Human Lab: shapes of the body (0 to 19) and of the
 * face (20 to 39), in standard deviations. Lean, as someone who rides a lot.
 */
const PERSON: Record<number, number> = {
  ...{ 0: -1.2, 1: -1.1, 2: -0.6, 3: -0.4 },
  ...{ 20: -0.28, 21: -0.73, 22: -0.03, 23: -0.2, 24: -1.42, 25: -0.74 },
  ...{ 26: -0.18, 27: 0.15, 28: 0.78, 29: -0.49, 30: -0.26, 31: 0.53 },
  ...{ 32: 0.08, 33: 0.2, 34: 0.28, 35: 0.73, 36: 0.35, 37: 0.38 },
  ...{ 38: -0.06, 39: 0.07 },
};

const KINDS = {
  ...{ f32: Float32Array, i16: Int16Array, u16: Uint16Array },
  ...{ i32: Int32Array, u32: Uint32Array, u8: Uint8Array, i8: Int8Array },
};

function load(name: string): Record<string, any> {
  let bytes = readFileSync(`${folder}${name}.bin`);
  if (bytes[0] === 0x1f) bytes = gunzipSync(bytes);
  const { buffer } = new Uint8Array(bytes);
  const size = new DataView(buffer).getUint32(0, true);
  const text = new TextDecoder().decode(new Uint8Array(buffer, 4, size));
  const { meta, arrays } = JSON.parse(text);
  const out: Record<string, any> = { meta };
  for (const [key, [kind, start, length]] of Object.entries<any>(arrays)) {
    const Kind = KINDS[kind as keyof typeof KINDS];
    out[key] = new Kind(buffer, 4 + size + start, length);
  }
  return out;
}

const SIDE = 1024;
/** Channels of an image, from 0 to 1 */
function image(name: string): (u: number, v: number) => number[] {
  const bytes = execFileSync(
    "convert",
    [
      `${folder}${name}.jpg`,
      "-resize",
      `${SIDE}x${SIDE}!`,
      "-depth",
      "8",
      "rgb:-",
    ],
    { maxBuffer: 1 << 26 },
  );
  return (u, v) => {
    const at = (t: number) =>
      Math.min(SIDE - 1, Math.max(0, Math.floor(t * SIDE)));
    const i = (at(v) * SIDE + at(u)) * 3;
    return [bytes[i] / 255, bytes[i + 1] / 255, bytes[i + 2] / 255];
  };
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* The skeleton */

const r = load("rig");
const rigData: RigData = {
  joints: r.meta.joints,
  params: r.meta.params,
  parents: r.par,
  offsets: r.offs,
  turns: r.prer,
  rest: r.ib,
  target: r.ptj,
  source: r.ptp,
  weight: r.ptw,
  limits: r.lim,
};
const joints = rigData.joints.length;

/* The three parts of the body, in one */

const parts = ["body", "arms", "head"].map(load);
const [body, , head] = parts;
const starts = [0, body.meta.nv, body.meta.nv + parts[1].meta.nv];
const total = starts[2] + head.meta.nv;
/** The rims have the same vertices */
const same = Int32Array.from({ length: total }, (_, i) => i);
[body.armr, body.headr].forEach((pairs: Uint16Array, k) => {
  for (let i = 0; i < pairs.length; i += 2) {
    same[starts[k + 1] + pairs[i]] = pairs[i + 1];
  }
});

const places = new Float32Array(total * 3);
parts.forEach((d, k) => {
  const at = starts[k] * 3;
  places.set(d.pos, at);
  for (const [shape, amount] of Object.entries(PERSON)) {
    const by = amount * d.ids[+shape];
    const from = +shape * d.pos.length;
    for (let i = 0; i < d.pos.length; i++)
      places[at + i] += by * d.id[from + i];
  }
});
let gap = 0;
same.forEach((to, i) => {
  const d = [0, 1, 2].map((c) => places[i * 3 + c] - places[to * 3 + c]);
  gap = Math.max(gap, Math.hypot(...d));
});
console.log("widest gap between two parts, cm", gap.toFixed(3));

/* How the flesh moves in the poses of a rider */

const every = {
  rows: r.nrow as Uint32Array,
  inputs: r.ncol as Uint16Array,
  weights: r.nw as Float32Array,
};
const all = new Correctives({ ...every, mix: new Float32Array(0) }, joints);
const units = every.rows.length - 1;
const answers = samplePoses(new Mover(new Rig(rigData)), (rig) => {
  all.update(rig);
  return Float32Array.from(all.answers);
});
console.log("poses", answers.length);

/** What an answer of each unit moves */
function moved(answer: ArrayLike<number>): Float32Array {
  const out = new Float32Array(total * 3);
  parts.forEach((d, k) => {
    for (let u = 0; u < units; u++) {
      if (!answer[u]) continue;
      const by = answer[u] * d.co_s[u];
      for (let i = d.co_st[u]; i < d.co_st[u + 1]; i++) {
        const v = (starts[k] + d.co_i[i]) * 3;
        for (let c = 0; c < 3; c++) out[v + c] += by * d.co_d[i * 3 + c];
      }
    }
  });
  return out;
}
const fields = answers.map(moved);
const dotOf = (a: Float32Array, b: Float32Array) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
};

/** The shapes which tell the most about the fields, one after the other */
const shapes: Float32Array[] = [];
{
  const n = fields.length;
  const gram = fields.map((a) => fields.map((b) => dotOf(a, b)));
  for (let s = 0; s < SHAPES; s++) {
    let v = Array.from({ length: n }, (_, i) => Math.sin(i * 1.7 + s) + 0.3);
    let size = 0;
    for (let turn = 0; turn < 400; turn++) {
      const next = gram.map((row) =>
        row.reduce((sum, x, i) => sum + x * v[i], 0),
      );
      size = Math.hypot(...next);
      v = next.map((x) => x / size);
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) gram[i][j] -= size * v[i] * v[j];
    }
    const shape = new Float32Array(total * 3);
    fields.forEach((f, i) => {
      for (let k = 0; k < f.length; k++)
        shape[k] += (v[i] / Math.sqrt(size)) * f[k];
    });
    shapes.push(shape);
  }
  let [worst, sum] = [0, 0];
  fields.forEach((f) => {
    const left = Float32Array.from(f);
    for (const shape of shapes) {
      const by = dotOf(f, shape);
      for (let k = 0; k < left.length; k++) left[k] -= by * shape[k];
    }
    for (let v = 0; v < total; v++) {
      const d = Math.hypot(left[v * 3], left[v * 3 + 1], left[v * 3 + 2]);
      worst = Math.max(worst, d);
      sum += d / total / fields.length;
    }
  });
  console.log(
    "left by the shapes, mm: mean",
    (sum * 10).toFixed(2),
    "worst",
    (worst * 10).toFixed(1),
  );
}
/** Only the units which answer in one of the poses */
const used = Array.from({ length: units }, (_, u) => u).filter((u) =>
  answers.some((a) => a[u] > 0),
);
const mix = new Float32Array(SHAPES * used.length);
used.forEach((u, i) => {
  parts.forEach((d, k) => {
    for (let at = d.co_st[u]; at < d.co_st[u + 1]; at++) {
      const v = (starts[k] + d.co_i[at]) * 3;
      for (let s = 0; s < SHAPES; s++) {
        for (let c = 0; c < 3; c++) {
          mix[s * used.length + i] +=
            d.co_s[u] * d.co_d[at * 3 + c] * shapes[s][v + c];
        }
      }
    }
  });
});
const rows = [0];
const inputs: number[] = [];
const weights: number[] = [];
for (const u of used) {
  for (let k = every.rows[u]; k < every.rows[u + 1]; k++) {
    inputs.push(every.inputs[k]);
    weights.push(every.weights[k]);
  }
  rows.push(inputs.length);
}
console.log("units", used.length, "inputs", inputs.length);

/* Colors: what melanin and blood give, as in Human Lab */

const skinOf = (m: number, blood: number): number[] => {
  const b = blood / (0.22 * m + 0.8);
  const melanin = [0.345, 0.495, 0.755].map((k) => Math.exp(-k * m));
  const red = [0.055, 0.78, 0.62].map((k) => Math.exp(-k * b));
  return [0.985, 0.855, 0.765].map((v, i) => v * melanin[i] * red[i]);
};
const BROWS = [0.045, 0.028, 0.018];
const maps = [
  { a: image("body_a"), c: image("body_c") },
  { a: image("arm_a"), c: image("arm_c") },
  { a: image("head_a"), c: image("head_c"), w: image("head_w") },
];
const tint = new Float32Array(total * 3).fill(0.4);
parts.forEach((d, k) => {
  const { a, c, w } = maps[k];
  for (let i = 0; i < d.vmap.length; i++) {
    const [u, v] = [d.uv[i * 2] / 65535, d.uv[i * 2 + 1] / 65535];
    // The face has a quarter of its map; below the neck, it uses the body's
    const neck = w && 2 * v > 0.985;
    const at: [number, number] = neck
      ? [u, ((v - 0.46) * 0.6836) / 0.48]
      : w
        ? [2 * u, 2 * v]
        : [u, v];
    const [melanin, blood] = (neck ? maps[0].a : a)(...at);
    const [stubble, , hair] = neck ? [0, 0, 0] : c(...at);
    const lip = w && !neck ? w(...at)[2] : 0;
    let color = skinOf(
      2.3 * melanin,
      Math.max(0, 1.2 * (blood - 0.42) + 0.42) + 0.55 * lip,
    );
    if (w) {
      const o = (starts[k] + d.vmap[i]) * 3;
      const p = [0, 1, 2].map((c) => places[o + c]);
      const dark = isFace(p) ? clamp(hair * 1.1) : 0;
      const rough = clamp(stubble * 1.2) * 0.4;
      color = color.map((x, q) => x * (1 - rough) + rough * 0.16);
      color = color.map((x, q) => x * (1 - dark) + dark * BROWS[q]);
    }
    tint.set(color, (starts[k] + d.vmap[i]) * 3);
  }
});

/* All in one surface */

const vertices = Array.from({ length: total }, (_, i): Vertex => {
  const k = i >= starts[2] ? 2 : i >= starts[1] ? 1 : 0;
  const d = parts[k];
  const o = (i - starts[k]) * 4;
  const w = new Map<number, number>();
  for (let q = 0; q < 4; q++) {
    const by = d.sw[o + q] / 65535;
    if (by) w.set(d.si[o + q], (w.get(d.si[o + q]) ?? 0) + by);
  }
  const b = new Float32Array(SHAPES * 3);
  shapes.forEach((shape, s) => {
    for (let c = 0; c < 3; c++) b[s * 3 + c] = shape[i * 3 + c];
  });
  const three = (from: Float32Array) => [0, 1, 2].map((c) => from[i * 3 + c]);
  return { p: three(places), c: three(tint), n: [0, 1, 0], w, b };
});
const triangles = parts.flatMap((d, k) =>
  Array.from(
    { length: d.face.length / 3 },
    (_, t) =>
      [0, 1, 2].map(
        (c) => same[starts[k] + d.vmap[d.face[t * 3 + c]]],
      ) as Triangle,
  ),
);
const whole = new Surface(vertices, triangles);
growHair(whole);
holdSkull(whole, rigData.joints.indexOf("c_head"));
const dressed = dress(whole);
/** The ones which the legs move come first */
const isMoving = ({ p, w }: Vertex) =>
  p[1] < 112 &&
  ![...w.keys()].some((j) => /_(uparm|lowarm|wrist)/.test(rigData.joints[j]));
const order = dressed.vertices
  .map((_, i) => i)
  .sort(
    (a, b) =>
      +isMoving(dressed.vertices[b]) - +isMoving(dressed.vertices[a]) || a - b,
  );
const rank = new Map(order.map((from, to) => [from, to]));
const out = order.map((i) => dressed.vertices[i]);
const layers = dressed.layers.map(({ name, triangles: t }) => ({
  name,
  triangles: t.map((c) => c.map((i) => rank.get(i)!)),
}));
const moving = out.filter(isMoving).length;

/* The file */

const n = out.length;
const held: number[] = [];
out.forEach(({ w }) => (held[w.size] = (held[w.size] ?? 0) + 1));
console.log("vertices by number of joints", held.join(" "));
/** The least size of a step, so that the most is 32767 or 127 */
const steps = (values: ArrayLike<number>, most: number) => {
  let max = 0;
  for (let i = 0; i < values.length; i++)
    max = Math.max(max, Math.abs(values[i]));
  return max / most;
};
const flat = Float32Array.from(out.flatMap(({ p }) => p));
const placeStep = steps(flat, 32767);
const shapeSteps: number[] = [];
const moves = new Int16Array(n * SHAPES * 3);
for (let s = 0; s < SHAPES; s++) {
  // So that the largest amount of this shape is as fine as wanted
  const most = Math.max(...fields.map((f) => Math.abs(dotOf(f, shapes[s]))));
  const step = FINE / most;
  shapeSteps.push(step);
  out.forEach(({ b }, i) => {
    for (let c = 0; c < 3; c++) {
      moves[(s * n + i) * 3 + c] = Math.round(b[s * 3 + c] / step);
    }
  });
}
const bones = new Uint8Array(n * HOLDERS);
const shares = new Uint16Array(n * HOLDERS);
out.forEach(({ w }, i) => {
  const most = [...w].sort((a, b) => b[1] - a[1]).slice(0, HOLDERS);
  const sum = most.reduce((s, [, v]) => s + v, 0);
  let left = 65535;
  most.forEach(([j, v], q) => {
    const share = q ? Math.round((v / sum) * 65535) : 0;
    left -= share;
    bones[i * HOLDERS + q] = j;
    shares[i * HOLDERS + q] = share;
  });
  // The largest one has what the others leave
  shares[i * HOLDERS] = left;
});
const file = pack(
  {
    joints: rigData.joints,
    params: rigData.params,
    placeStep,
    shapeSteps,
    moving,
    layers: layers.map(({ name, triangles: t }) => [name, t.length * 3]),
  },
  {
    parents: rigData.parents,
    offsets: rigData.offsets,
    turns: rigData.turns,
    rest: rigData.rest,
    target: rigData.target,
    source: rigData.source,
    weight: rigData.weight,
    limits: rigData.limits,
    rows: Uint32Array.from(rows),
    inputs: Uint16Array.from(inputs),
    weights: Float32Array.from(weights),
    mix,
    places: Int16Array.from(flat, (v) => Math.round(v / placeStep)),
    moves,
    bones,
    shares,
    // Square roots, as the dark ones need more steps
    colors: Uint8Array.from(
      out.flatMap(({ c }) =>
        c.map((v) => Math.round(255 * Math.sqrt(clamp(v)))),
      ),
    ),
    index: Uint32Array.from(layers.flatMap(({ triangles: t }) => t.flat())),
  },
);
const small = gzipSync(file, { level: 9 });
writeFileSync(OUT, small);
console.log(
  `${n} vertices, ${moving} moving, ${layers.map((l) => `${l.name} ${l.triangles.length}`).join(", ")} triangles`,
);
console.log(
  `${(file.length / 1e6).toFixed(2)} MB, ${(small.length / 1e6).toFixed(2)} compressed`,
);
