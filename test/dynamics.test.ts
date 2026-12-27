import assert from "node:assert/strict";
import { test } from "node:test";
import { RING } from "../src/sim/dynamics/drivetrain.ts";
import { DynamicChain } from "../src/sim/dynamics/index.ts";
import { DEFAULT_PARAMS as P } from "../src/sim/dynamics/params.ts";
import {
  NO_LOSS,
  NO_RIDER,
  SETUP,
  TAU,
  average,
  below,
  copy,
  energy,
  lowerPins,
  near,
  peakTension,
  run,
} from "./dynamics-helpers.ts";

/** Largest distance of the lower run to a catenary of same ends and length, mm */
function catenaryError(chain: DynamicChain): number {
  const d = chain.dynamics.drivetrain;
  const g = Math.hypot(d.gx, d.gy);
  const [upX, upY] = [-d.gx / g, -d.gy / g];
  // Horizontal and vertical positions
  const points = lowerPins(d)
    .filter((i) => d.push[i] === 0)
    .filter((i) => d.q[2 * i] > 0.03 && d.q[2 * i] < d.chainstay - 0.06)
    .map((i) => [d.q[2 * i], d.q[2 * i + 1]])
    .map(([x, y]) => [x * upY - y * upX, x * upX + y * upY]);
  const arc = [0];
  for (let k = 1; k < points.length; k++) {
    const [[x0, y0], [x1, y1]] = [points[k - 1], points[k]];
    arc.push(arc[k - 1] + Math.hypot(x1 - x0, y1 - y0));
  }
  const [first, last] = [points[0], points.at(-1)!];
  const width = last[0] - first[0];
  const rise = last[1] - first[1];
  const length = arc.at(-1)!;
  const ratio = Math.sqrt(length ** 2 - rise ** 2) / width;
  let A = Math.sqrt(6 * (ratio - 1));
  for (let k = 0; k < 50; k++) {
    A -= (Math.sinh(A) - ratio * A) / (Math.cosh(A) - ratio);
  }
  const a = width / (2 * A);
  const lowest = width / 2 - a * Math.atanh(rise / length);
  const errors = points.map(([x, y], k) => {
    const s = Math.asinh(arc[k] / a - Math.sinh(lowest / a));
    const dy = a * (Math.cosh(s) - Math.cosh(lowest / a));
    return Math.hypot(first[0] + lowest + a * s - x, first[1] + dy - y);
  });
  assert.ok(points.length > 15);
  return 1000 * Math.max(...errors);
}

test("the slack run hangs as a catenary", (t) => {
  for (const chainstay of [404, 405, 406, 406.5]) {
    const chain = new DynamicChain({ ...SETUP, chainstay });
    below(t, `after a reset, ${chainstay}, mm`, catenaryError(chain), 0.05);

    const { drivetrain: d } = chain.dynamics;
    for (const i of lowerPins(d)) d.v[2 * i + 1] -= 0.3;
    chain.dynamics.restart();
    run(chain, 5, 0);
    below(t, "after a shake, mm", catenaryError(chain), 0.05);
    const speeds = lowerPins(d).map((i) =>
      Math.hypot(d.v[2 * i], d.v[2 * i + 1]),
    );
    below(t, "speed, mm/s", 1000 * Math.max(...speeds), 1);
  }
});

test("a chainstay too long tensions both runs", (t) => {
  const chain = new DynamicChain({ ...SETUP, chainstay: 407 });
  const expected = (-chain.slack / 1000 / SETUP.links) * P.linkStiffness;
  near(t, "upper run, N", chain.upperTension, expected, 0.15);
  near(t, "lower run, N", chain.lowerTension, chain.upperTension, 0.05);
});

test("a free ring which turns has the centrifugal tension", (t) => {
  const params = { ...NO_LOSS, ...NO_RIDER, gravity: 1e-9 };
  const chain = new DynamicChain(SETUP, params);
  const { dynamics } = chain;
  const { drivetrain: d } = dynamics;
  const speed = 40;
  const half = Math.PI / d.n;
  const link = d.longest[0];
  d.longest.fill(link);
  const expected = (P.pinMass * speed ** 2 * link) / (4 * Math.sin(half) ** 2);
  const stretched = link + expected / P.linkStiffness;
  const radius = stretched / (2 * Math.sin(half));
  for (let i = 0; i < d.n; i++) {
    const [x, y] = [Math.cos(2 * half * i), Math.sin(2 * half * i)];
    // Far away from the wheels
    d.q.set([5 + radius * x, radius * y], 2 * i);
    d.v.set([-speed * radius * y, speed * radius * x], 2 * i);
  }
  dynamics.restart();
  const before = energy(chain, params).pins;
  for (let k = 0; k < 3000; k++) assert.ok(dynamics.substep(0));
  const mean = d.tension.reduce((sum, v) => sum + v, 0) / d.n;
  near(t, "tension, N", mean, expected, 0.002);
  near(t, "kinetic energy, J", energy(chain, params).pins, before, 0.001);
});

test("the tension decays along the teeth of the chainring", (t) => {
  const chain = new DynamicChain(
    { ...SETUP, chainstay: 405 },
    { rollerFriction: 0, pinFriction: 0, jointMoment: 0, jointViscosity: 0 },
  );
  run(chain, 20, 80);
  const { n, wheel, wheels, push, tension } = chain.dynamics.drivetrain;
  const ratios: number[] = [];
  for (let i = 0; i < n; i++) {
    if (wheel[i] !== RING || push[i] < 5) continue;
    ratios.push(tension[(i + n - 1) % n] / tension[i]);
  }
  const step = Math.PI / SETUP.chainring;
  const seat = Math.acos(wheels[RING].cosHalf);
  const pressure = Math.PI / 2 - seat - step;
  const expected = Math.sin(pressure) / Math.sin(pressure + 2 * step);
  const mean = ratios.reduce((sum, r) => sum + r, 0) / ratios.length;
  assert.ok(ratios.length > 5);
  t.diagnostic(ratios.map((r) => r.toFixed(3)).join(" "));
  near(t, "ratio", mean, expected, 0.05);
});

test("a tight run vibrates like a string", (t) => {
  const setup = { ...SETUP, chainstay: 407 };
  const still = new DynamicChain(setup, { ...NO_LOSS, substep: 1 / 12000 });
  const { dynamics } = still;
  const { drivetrain: d } = dynamics;
  const pins = lowerPins(d);
  const [x0, x1] = [d.q[2 * pins[0]], d.q[2 * pins.at(-1)!]];
  for (const i of pins) {
    d.v[2 * i + 1] +=
      0.05 * Math.sin((Math.PI * (d.q[2 * i] - x0)) / (x1 - x0));
  }
  dynamics.restart();
  const middle = 2 * pins[pins.length >> 1] + 1;
  const rest = d.q[middle];
  const crossings: number[] = [];
  let previous = 0;
  for (let k = 1; k <= 0.6 / dynamics.h; k++) {
    dynamics.substep(0);
    const y = d.q[middle] - rest;
    if (previous < 0 && y >= 0)
      crossings.push((k - y / (y - previous)) * dynamics.h);
    previous = y;
  }
  const frequency = (crossings.length - 1) / (crossings.at(-1)! - crossings[0]);
  const [ring, cog] = d.wheels;
  const length = Math.sqrt(0.407 ** 2 - (ring.radius - cog.radius) ** 2);
  const string =
    Math.sqrt((still.lowerTension * P.pitch) / P.pinMass) / (2 * length);
  near(t, "first mode, Hz", frequency, string, 0.03);
});

test("the legs launch the bike with a limited torque", (t) => {
  const chain = new DynamicChain(SETUP);
  const { w } = chain.dynamics.drivetrain;
  const goal = (79.2 * TAU) / 60;
  assert.ok(w[RING] === 0);
  while (-chain.dynamics.drivetrain.w[RING] < goal && chain.time < 20) {
    chain.step(1 / 60, 80);
  }
  t.diagnostic(`0 to 79.2 rpm: ${chain.time.toFixed(2)} s`);
  assert.ok(chain.time > 5.9 && chain.time < 7.5, `${chain.time}`);
});

test("the lower run pulls when the rider holds back the bike", (t) => {
  const chain = new DynamicChain(SETUP);
  run(chain, 15, 80);
  const start = chain.time;
  while (chain.lowerTension < 50 && chain.time < start + 1) {
    chain.step(1 / 3000, -80);
  }
  below(t, "delay, ms", 1000 * (chain.time - start), 100);
  const mean = average(chain, 1, -80);
  t.diagnostic(
    `${mean.lower.toFixed(0)} N below, ${mean.upper.toFixed(0)} N above`,
  );
  assert.ok(mean.lower > mean.upper);
});

test("a small change of cadence does not shake the chain", (t) => {
  const chain = new DynamicChain(SETUP);
  run(chain, 20, 80);
  below(t, "80 to 75 rpm, peak, N", peakTension(chain, 2, 75), 700);
});

test("no energy is created", (t) => {
  const ride = new DynamicChain(SETUP);
  run(ride, 10, 80);
  const rest = new DynamicChain(SETUP);
  run(rest, 1, 0);
  for (const [name, from, seconds] of [
    ["coasting", ride, 4],
    ["plucked", rest, 2],
  ] as const) {
    const chain = copy(from, NO_RIDER);
    const { dynamics } = chain;
    if (from === rest) {
      const { q, v } = dynamics.drivetrain;
      for (const i of lowerPins(dynamics.drivetrain)) {
        const part = (q[2 * i] - 0.08) / 0.22;
        if (part > 0 && part < 1)
          v[2 * i + 1] -= 0.3 * Math.sin(Math.PI * part);
      }
      dynamics.restart();
    }
    const energies = [energy(chain).total];
    let previous = energies[0];
    let rise = 0;
    for (let k = 1; k <= seconds * 3000; k++) {
      dynamics.substep(0);
      const { total } = energy(chain);
      rise = Math.max(rise, total - previous);
      previous = total;
      if (k % 750 === 0) energies.push(total);
    }
    for (let k = 1; k < energies.length; k++) {
      assert.ok(energies[k] < energies[k - 1], `${name}: ${energies}`);
    }
    below(t, `${name}, rise in a substep, J`, rise, 0.01);
    const loss = (energies[0] - energies.at(-1)!) / seconds;
    below(t, `${name}, loss, W`, loss, 1);
  }
});
