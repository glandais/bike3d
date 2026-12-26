import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ROAD_PARAMS as DEFAULT_PARAMS,
  computeGeometry,
  distance,
  geometryWarnings,
  type GeometryParams,
} from "../src/geometry.ts";

const ROAD_EXTRAS = { lowerHeadset: 0, tireWidth: 25, crankLength: 172.5 };

// Reference values computed with the original flatten.js implementation.
type Name = "r" | "bb" | "j" | "s" | "c" | "f";
const REFERENCE: {
  params: GeometryParams;
  points: Record<Name, number[]>;
}[] = [
  {
    params: {
      stack: 575,
      reach: 389,
      chainStay: 430,
      bbDrop: 72,
      seattubeCC: 530,
      seattubeAngle: 73.5,
      headtubeAngle: 72,
      forkLength: 395,
      forkOffset: 52,
      ...ROAD_EXTRAS,
    },
    points: {
      r: [0, 0],
      bb: [423.9292, -72],
      j: [273.4011, 436.1745],
      s: [812.9292, 503],
      c: [860.5856, 356.329],
      f: [1031.0399, 0],
    },
  },
  {
    params: {
      stack: 640,
      reach: 420,
      chainStay: 430,
      bbDrop: 72,
      seattubeCC: 530,
      seattubeAngle: 73.5,
      headtubeAngle: 72,
      forkLength: 395,
      forkOffset: 52,
      ...ROAD_EXTRAS,
    },
    points: {
      r: [0, 0],
      bb: [423.9292, -72],
      j: [273.4011, 436.1745],
      s: [843.9292, 568],
      c: [912.7053, 356.329],
      f: [1083.1597, 0],
    },
  },
  {
    params: {
      stack: 575,
      reach: 389,
      chainStay: 430,
      bbDrop: 72,
      seattubeCC: 530,
      seattubeAngle: 73.5,
      headtubeAngle: 68,
      forkLength: 395,
      forkOffset: 44,
      ...ROAD_EXTRAS,
    },
    points: {
      r: [0, 0],
      bb: [423.9292, -72],
      j: [273.4011, 436.1745],
      s: [812.9292, 503],
      c: [875.7652, 347.4757],
      f: [1063.61, 0],
    },
  },
  {
    params: {
      stack: 575,
      reach: 389,
      chainStay: 390,
      bbDrop: 20,
      seattubeCC: 530,
      seattubeAngle: 73.5,
      headtubeAngle: 72,
      forkLength: 395,
      forkOffset: 52,
      ...ROAD_EXTRAS,
    },
    points: {
      r: [0, 0],
      bb: [389.4868, -20],
      j: [238.9587, 488.1745],
      s: [778.4868, 555],
      c: [843.039, 356.329],
      f: [1013.4933, 0],
    },
  },
  {
    params: {
      stack: 575,
      reach: 389,
      chainStay: 430,
      bbDrop: 72,
      seattubeCC: 450,
      seattubeAngle: 78,
      headtubeAngle: 72,
      forkLength: 370,
      forkOffset: 52,
      ...ROAD_EXTRAS,
    },
    points: {
      r: [0, 0],
      bb: [423.9292, -72],
      j: [330.369, 368.1664],
      s: [812.9292, 503],
      c: [868.3835, 332.3295],
      f: [1031.0399, 0],
    },
  },
];

test("matches the original implementation", () => {
  for (const { params, points } of REFERENCE) {
    const g = computeGeometry(params);
    for (const [name, [x, y]] of Object.entries(points)) {
      const p = g[name as Name];
      assert.ok(Math.abs(p.x - x) < 1e-3, `${name}.x: ${p.x} != ${x}`);
      assert.ok(Math.abs(p.y - y) < 1e-3, `${name}.y: ${p.y} != ${y}`);
    }
  }
});

test("respects the input lengths", () => {
  const g = computeGeometry(DEFAULT_PARAMS);
  assert.ok(Math.abs(distance(g.r, g.bb) - DEFAULT_PARAMS.chainStay) < 1e-6);
  assert.ok(Math.abs(distance(g.c, g.f) - DEFAULT_PARAMS.forkLength) < 1e-6);
  assert.deepEqual(geometryWarnings(DEFAULT_PARAMS, g), []);
});

test("warns about impossible bikes", () => {
  const warningsFor = (o: Partial<GeometryParams>) => {
    const p = { ...DEFAULT_PARAMS, ...o };
    return geometryWarnings(p, computeGeometry(p)).join();
  };
  assert.match(warningsFor({ stack: 450 }), /Head tube too short/);
  assert.match(warningsFor({ forkLength: 300 }), /Fork too short/);
  assert.match(warningsFor({ chainStay: 380 }), /Rear tire/);
});
