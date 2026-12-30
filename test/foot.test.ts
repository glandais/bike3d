import assert from "node:assert/strict";
import { test } from "node:test";
import { footAngle } from "../src/sim/foot.ts";

const RAD = Math.PI / 180;
/** Degrees that the toes are down, by degrees after the top of the turn */
const down = (after: number) => -footAngle((90 - after) * RAD) / RAD;
const TURN = Array.from({ length: 360 }, (_, i) => i);

test("the foot is almost level when it pushes, and leans when it comes back", () => {
  assert.ok(down(90) > 0 && down(90) < 6, `${down(90)}`);
  assert.ok(down(270) > 20 && down(270) < 30, `${down(270)}`);
  for (const a of TURN) assert.ok(down(a) > 0 && down(a) < 30, `${a}`);
  assert.ok(Math.abs(down(0) - down(360)) < 1e-9);
});

test("a leg follows the pedals: its knee and its ankle bend as on a bike", () => {
  // Hip above the saddle, thigh, shin, and ankle from the axle of the pedal, mm
  const hip = [-205, 745];
  const [thigh, shin] = [430, 430];
  const [behind, above] = [125, 105];
  const crank = 172.5;
  const joints = TURN.map((after) => {
    const a = (90 - after) * RAD;
    const foot = footAngle(a);
    const [c, s] = [Math.cos(foot), Math.sin(foot)];
    const ankle = [
      crank * Math.cos(a) - behind * c - above * s,
      crank * Math.sin(a) - behind * s + above * c,
    ];
    const [dx, dy] = [hip[0] - ankle[0], hip[1] - ankle[1]];
    const reach = Math.hypot(dx, dy);
    assert.ok(reach < thigh + shin, `leg too short at ${after}`);
    const angle = (x: number, y: number, z: number) =>
      Math.acos((x * x + y * y - z * z) / (2 * x * y)) / RAD;
    // Between the shin, whose knee is in front, and the sole
    const up = Math.atan2(dy, dx) / RAD - angle(shin, reach, thigh);
    return { knee: angle(thigh, shin, reach), ankle: up - foot / RAD };
  });
  const of = (key: "knee" | "ankle") => joints.map((j) => j[key]);
  const [least, most] = [Math.min(...of("knee")), Math.max(...of("knee"))];
  assert.ok(least > 60 && least < 80, `bent knee: ${least}`);
  assert.ok(most > 135 && most < 155, `straight knee: ${most}`);
  const range = Math.max(...of("ankle")) - Math.min(...of("ankle"));
  assert.ok(range > 10 && range < 35, `ankle: ${range}`);
  // No jump between two degrees
  joints.forEach(({ ankle }, i) => {
    const next = joints[(i + 1) % joints.length].ankle;
    assert.ok(Math.abs(next - ankle) < 1, `${i}`);
  });
});
