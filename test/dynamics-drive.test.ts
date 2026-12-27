import assert from "node:assert/strict";
import { test } from "node:test";
import { PITCH } from "../src/sim/chain.ts";
import { COG, RING } from "../src/sim/dynamics/drivetrain.ts";
import { DynamicChain } from "../src/sim/dynamics/index.ts";
import { DEFAULT_PARAMS as P } from "../src/sim/dynamics/params.ts";
import {
  SETUP,
  TAU,
  average,
  near,
  run,
  slackSetup,
} from "./dynamics-helpers.ts";

test("tensions, power and efficiency of a steady ride", (t) => {
  for (const [ring, cog, links] of [
    [51, 15, 98],
    [48, 16, 100],
    [44, 11, 94],
    [60, 20, 110],
  ]) {
    const chain = new DynamicChain(slackSetup(ring, cog, links, 2));
    run(chain, 20, 80);
    const mean = average(chain, 3, 80);
    // The chain advances by one pitch for each tooth, not on the pitch circle
    const teeth = cog * P.pitch;
    const joints = P.pinFriction * P.pinRadius * (mean.upper + mean.lower);
    const drag = (mean.output / mean.wheel + joints) * (TAU / teeth);
    near(t, `${ring}x${cog}, N`, mean.upper - mean.lower, drag, 0.01);
    if (ring !== SETUP.chainring) continue;
    const loss = joints * (mean.crank + mean.wheel);
    t.diagnostic(`lost: ${mean.loss.toFixed(3)} W, theory ${loss.toFixed(3)}`);
    assert.ok(mean.loss > 0.95 * loss && mean.loss < 1.3 * loss);
    const efficiency = 1 - mean.loss / mean.input;
    t.diagnostic(`efficiency: ${(100 * efficiency).toFixed(2)}%`);
  }
});

/**
 * Chain between two rigid polygons, whose vertices are at the angles a and b:
 * constant when the straight run, tangent to both of them, moves without slip.
 */
function polygonPhase(ring: number, cog: number, chainstay: number) {
  const steps = [TAU / ring, TAU / cog];
  const radii = steps.map((step) => PITCH / (2 * Math.sin(step / 2)));
  const top = Math.PI / 2 + Math.asin((radii[0] - radii[1]) / chainstay);
  const vertex = (r: number, angle: number, k: number) => [
    (r === 0 ? chainstay : 0) + radii[r] * Math.cos(angle + k * steps[r]),
    radii[r] * Math.sin(angle + k * steps[r]),
  ];
  return (a: number, b: number): number => {
    const i0 = Math.round((top - a) / steps[0]);
    const j0 = Math.round((top - b) / steps[1]);
    for (let i = i0 - 2; i <= i0 + 2; i++) {
      for (let j = j0 - 2; j <= j0 + 2; j++) {
        const [x, y] = vertex(0, a, i);
        const [x1, y1] = vertex(1, b, j);
        const [dx, dy] = [x1 - x, y1 - y];
        const isOutside = ([px, py]: number[]) =>
          dx * (py - y) - dy * (px - x) < -1e-9;
        const others = [-3, -2, -1, 0, 1, 2, 3].flatMap((m) => [
          vertex(0, a, i + m),
          vertex(1, b, j + m),
        ]);
        if (!others.some(isOutside)) return i + Math.hypot(dx, dy) / PITCH - j;
      }
    }
    throw new Error("no tangent");
  };
}

test("the wheel moves as if driven by polygons", (t) => {
  for (const [ring, cog, links, expectedSwing] of [
    [51, 15, 98, 1.09],
    [30, 10, 86, 3.91],
    [44, 22, 98, 0.46],
  ]) {
    const setup = slackSetup(ring, cog, links, 2);
    const ratio = ring / cog;
    const phase = polygonPhase(ring, cog, setup.chainstay);
    const start = phase(0.3, 0.2);
    let [min, max, slowest, fastest] = [Infinity, -Infinity, Infinity, 0];
    let previous = 0;
    const count = 4000;
    const step = (3 * TAU) / ring / count;
    for (let k = 0; k <= count; k++) {
      // Angle of the sprocket which keeps the phase
      const a = 0.3 - k * step;
      let low = 0.15 - k * step * ratio;
      let high = low + 0.1;
      const sign = Math.sign(phase(a, low) - start);
      for (let i = 0; i < 40; i++) {
        const middle = (low + high) / 2;
        if (Math.sign(phase(a, middle) - start) === sign) low = middle;
        else high = middle;
      }
      const error = low + k * step * ratio;
      min = Math.min(min, error);
      max = Math.max(max, error);
      if (k > 0) {
        const speed = (previous - low) / step / ratio;
        slowest = Math.min(slowest, speed);
        fastest = Math.max(fastest, speed);
      }
      previous = low;
    }
    const swing = 1000 * (max - min);
    near(t, `${ring}x${cog}, polygons, mrad`, swing, expectedSwing, 0.02);
    if (ring !== 44) {
      const ripple = Math.PI ** 2 / (2 * cog ** 2);
      near(t, "ripple of the speed", fastest - slowest, ripple, 0.1);
    }

    const chain = new DynamicChain(setup, {
      wheelInertia: 0.02,
      crankInertia: 50,
      legTorque: 1e4,
    });
    run(chain, 15, 5);
    const { dynamics } = chain;
    const errors: number[] = [];
    for (let i = 0; i < ((60 / 5) * 12 * 3000) / ring; i++) {
      dynamics.substep(5);
      const { a } = dynamics.drivetrain;
      errors.push(1000 * (a[COG] - ratio * a[RING]));
    }
    const simulated = Math.max(...errors) - Math.min(...errors);
    near(t, "simulated, mrad", simulated, swing, 0.4);
  }
});
