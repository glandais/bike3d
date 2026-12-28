import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import * as THREE from "three";
import { createDrawing, type DrawingOptions } from "../src/cad/drawing.ts";
import { DxfWriter } from "../src/cad/dxf.ts";
import {
  join,
  simplify,
  trace,
  type Outlines,
  type Polyline,
} from "../src/cad/outlines.ts";
import { solidsOf } from "../src/cad/solids.ts";
import { usualCockpit } from "../src/cockpit.ts";
import { computeGeometry, TRACK_PARAMS } from "../src/geometry.ts";
import { setLanguage } from "../src/i18n/i18n.ts";

afterEach(() => setLanguage("en"));

const AXIS = { x: 0, y: 0, dx: 0, dy: 1 };
const material = new THREE.MeshBasicMaterial();

const box = (
  x: number,
  y: number,
  z: number,
  size: [number, number, number],
) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(x, y, z);
  return mesh;
};

const lengthOf = (lines: Polyline[] = []) => {
  let length = 0;
  for (const line of lines) {
    for (let i = 2; i < line.length; i += 2) {
      length += Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]);
    }
  }
  return length;
};

/** Pairs of a DXF file: code, value */
const pairsOf = (dxf: string): [number, string][] => {
  const lines = dxf.trimEnd().split("\n");
  assert.equal(lines.length % 2, 0);
  return Array.from({ length: lines.length / 2 }, (_, i) => [
    Number(lines[2 * i]),
    lines[2 * i + 1],
  ]);
};

test("a box gives its outline from each side", () => {
  const solids = solidsOf("A", box(50, 20, 0, [100, 40, 10]));
  const announced: string[] = [];
  const { outlines, boxes, reach } = trace(
    { solids, views: ["side", "front", "top"], axis: { ...AXIS, x: 50 } },
    (view) => announced.push(view),
  );
  assert.deepEqual(announced, ["side", "front", "top"]);
  for (const [view, expected] of [
    ["side", 280],
    ["front", 100],
    ["top", 220],
  ] as const) {
    const lines = outlines[view]!.A;
    assert.equal(lines.length, 1);
    assert.ok(Math.abs(lengthOf(lines) - expected) < 0.1, view);
  }
  assert.deepEqual(boxes.A, { min: [0, 0, -5], max: [100, 40, 5] });
  assert.ok(Math.abs(reach - 40) < 1e-6);
});

test("what is behind a part is hidden, on the side of the viewer only", () => {
  const solids = [
    ...solidsOf("NEAR", box(0, 0, 20, [100, 100, 10])),
    ...solidsOf("FAR", box(0, 0, 0, [40, 40, 10])),
  ];
  const { outlines } = trace({ solids, views: ["side", "top"], axis: AXIS });
  assert.equal(lengthOf(outlines.side!.FAR), 0);
  assert.ok(lengthOf(outlines.side!.NEAR) > 399);
  assert.ok(lengthOf(outlines.top!.FAR) > 90);
});

test("a tube is drawn without the edges of its mesh", () => {
  const tube = new THREE.Mesh(
    new THREE.CylinderGeometry(15, 15, 200, 48, 10),
    material,
  );
  const { outlines } = trace({
    solids: solidsOf("A", tube),
    views: ["side"],
    axis: AXIS,
  });
  assert.ok(Math.abs(lengthOf(outlines.side!.A) - 460) < 2);
});

test("only takes what is shown, and all the instances", () => {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, 3);
  for (let i = 0; i < 3; i++) {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(10 * i, 0, 0));
  }
  mesh.count = 2;
  const hidden = box(0, 0, 0, [1, 1, 1]);
  hidden.visible = false;
  const printed = box(0, 0, 0, [1, 1, 1]);
  printed.material = new THREE.MeshBasicMaterial({ transparent: true });
  const group = new THREE.Group().add(mesh, hidden, printed);
  group.position.x = 5;
  const solids = solidsOf("A", group);
  assert.equal(solids.length, 1);
  assert.equal(solids[0].matrices.length, 32);
  assert.equal(solids[0].matrices[16 + 12], 15);
});

test("joins the segments and forgets the useless points", () => {
  const lines = join([0, 0, 10, 0, 20, 0, 10, 0, 10, 0, 0, 0, 20, 0, 20, 5]);
  assert.equal(lines.length, 1);
  assert.deepEqual(simplify(lines[0]), [0, 0, 20, 0, 20, 5]);
});

test("the letters which are not ASCII are written with their codes", () => {
  const dxf = new DxfWriter([], 1);
  dxf.text("0", "Déport 73,5° – l’axe", { x: 0, y: 0 });
  const file = dxf.toString({ x: 0, y: 0 }, { x: 1, y: 1 });
  assert.match(file, /D\\U\+00E9port 73,5%%d - l'axe/);
  assert.match(file, /^[\n -~]*$/);
});

const drawing = (options: Partial<DrawingOptions>, outlines: Outlines = {}) =>
  createDrawing({
    name: "Test",
    params: { ...TRACK_PARAMS },
    bike: computeGeometry(TRACK_PARAMS),
    cockpit: usualCockpit("track", "custom"),
    saddleHeight: 754,
    slot: { min: 392, max: 412 },
    chainLine: 42,
    crank: 0,
    tracing: { outlines: { side: outlines }, boxes: {}, reach: 750 },
    views: ["side", "front", "rear", "top"],
    geometry: true,
    sizes: true,
    ...options,
  });

/** Entities of a type, with their first value for each code */
const entities = (dxf: string, type: string) => {
  const found: Map<number, string>[] = [];
  let current: Map<number, string> | null = null;
  let inside = false;
  for (const [code, value] of pairsOf(dxf)) {
    if (code === 2 && value === "ENTITIES") inside = true;
    if (!inside) continue;
    if (code === 0) {
      current = value === type ? new Map() : null;
      if (current) found.push(current);
    } else if (current && !current.has(code)) current.set(code, value);
  }
  return found;
};

test("the dimensions measure what they say", () => {
  const dxf = drawing({ sizes: false });
  const g = computeGeometry(TRACK_PARAMS);
  const dimensions = entities(dxf, "DIMENSION");
  const written = new Map(
    dimensions.map((d) => {
      const at = (code: number) => Number(d.get(code));
      if (d.get(70) !== "0") return [d.get(1)!, 0];
      const a = (at(50) * Math.PI) / 180;
      const length =
        (at(14) - at(13)) * Math.cos(a) + (at(24) - at(23)) * Math.sin(a);
      return [d.get(1)!, Math.abs(length)];
    }),
  );
  for (const [label, value] of [
    ["Stack", TRACK_PARAMS.stack],
    ["Reach", TRACK_PARAMS.reach],
    ["Chainstay", TRACK_PARAMS.chainStay],
    ["BB drop", TRACK_PARAMS.bbDrop],
    ["BB height", g.bbHeight],
    ["Seat tube C-T", TRACK_PARAMS.seattubeCT],
    ["Head tube", g.headTubeLength],
    ["Effective top tube", g.effectiveTopTube],
    ["Fork", TRACK_PARAMS.forkLength],
    ["Offset", TRACK_PARAMS.forkOffset],
    ["Trail", g.trail],
    ["Wheelbase", g.wheelbase],
    ["Front center", g.frontCenter],
    ["Crank", TRACK_PARAMS.crankLength],
    ["Chain line", 42],
  ] as const) {
    const text = `${label} ${Math.round(value * 10) / 10}`;
    const measured = written.get(text);
    assert.ok(measured !== undefined, text);
    assert.ok(Math.abs(measured - value) < 1e-3, text);
  }
  assert.ok(written.has("75.5%%d"));
  assert.ok(written.has("74%%d"));
});

test("each dimension has its block, each layer is declared", () => {
  const dxf = drawing(
    {},
    {
      FRAME: [
        [0, 0, 5, 5],
        [0, 0, 5, 0, 5, 5, 0, 0],
      ],
    },
  );
  const pairs = pairsOf(dxf);
  assert.ok(pairs.every(([code]) => Number.isInteger(code)));
  assert.ok(!/NaN|Infinity|undefined/.test(dxf));
  const blocks = new Set<string>();
  const layers = new Set<string>();
  pairs.forEach(([code, value], i) => {
    if (code === 0 && value === "BLOCK") blocks.add(pairs[i + 2][1]);
    if (code === 0 && value === "LAYER") layers.add(pairs[i + 1][1]);
  });
  const dimensions = entities(dxf, "DIMENSION");
  assert.ok(dimensions.length > 20);
  assert.equal(blocks.size, dimensions.length);
  for (const d of dimensions) assert.ok(blocks.has(d.get(2)!));
  for (const [code, value] of pairs) {
    if (code === 8) assert.ok(layers.has(value), value);
  }
  assert.deepEqual(pairs.at(-1), [0, "EOF"]);
  assert.equal(entities(dxf, "POLYLINE")[0].get(70), "1");
});

test("draws only the views and the dimensions which are asked", () => {
  setLanguage("fr");
  const dxf = drawing({ views: ["top"], geometry: false, sizes: false });
  assert.equal(entities(dxf, "DIMENSION").length, 0);
  const texts = entities(dxf, "TEXT").map((d) => d.get(1));
  assert.ok(texts.includes("Dessus"));
  assert.ok(!texts.includes("Avant"));
});
