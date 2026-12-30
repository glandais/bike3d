import assert from "node:assert/strict";
import { test } from "node:test";
import { createHandlebar, CUSTOM_BAR } from "../../src/bike/road/cockpit.ts";
import { createQuillCockpit } from "../../src/bike/track/cockpit.ts";
import { createFlatBar } from "../../src/bike/flat-bar.ts";
import { createMaterials } from "../../src/bike/materials.ts";
import { HOODS } from "../../src/bike/road/hoods.ts";
import { type BarPlace, findBar } from "../../src/bike/rider/bar-place.ts";
import { gripOf, wristBend } from "../../src/bike/rider/grips.ts";
import {
  BODY,
  REFERENCE,
  SOLE,
  angleAt,
  poseLeg,
} from "../../src/bike/rider/pose.ts";
import { reachBar } from "../../src/bike/rider/reach.ts";
import { type PedalAt, Rider } from "../../src/bike/rider/rider.ts";
import { curveThrough, v3 } from "../../src/bike/shapes.ts";
import { FLAT_SIZES, usualCockpit } from "../../src/cockpit.ts";
import { computeGeometry, DEFAULT_PARAMS } from "../../src/geometry.ts";
import {
  HANDS,
  POSITIONS,
  type Position,
  fittedHeight,
  heightLimits,
  positionOf,
  riderHeight,
  usualRider,
} from "../../src/rider.ts";
import { footAngle } from "../../src/sim/foot.ts";
import { canvases } from "../canvas.ts";

canvases();
const m = createMaterials();
const near = (a: number, b: number, by: number, text = "") =>
  assert.ok(Math.abs(a - b) <= by, `${text} ${a}, not ${b}`);

/** A usual road bike, from its bottom bracket */
const SADDLE = v3(-210, 710);
const BAR = v3(470, 600);
const CRANK = 172.5;
const pedal: PedalAt = (a) => ({
  p: v3(CRANK * Math.cos(a), CRANK * Math.sin(a), 120),
  foot: footAngle(a),
});

const drops = findBar(createHandlebar(m, null, CUSTOM_BAR, HOODS.di2))!;
const flat = findBar(createFlatBar(m, FLAT_SIZES))!;
const track = findBar(
  createQuillCockpit(
    m,
    computeGeometry(DEFAULT_PARAMS.track),
    usualCockpit("track", "custom"),
  ),
)!;

const reach = (name: Position, { holds }: BarPlace = drops) => {
  const [behind, above] = BODY.seat;
  const hip = SADDLE.clone().add(v3(-behind, above));
  return reachBar({ holds, center: BAR, ...POSITIONS[name], hip, scale: 1 });
};
const pose = (name: Position) => reach(name).pose;

test("the bones keep their length in every position", () => {
  for (const name of Object.keys(POSITIONS) as Position[]) {
    const { shoulder, elbow, wrist } = pose(name);
    near(shoulder.distanceTo(elbow), BODY.upperArm, 0.5, name);
    near(elbow.distanceTo(wrist), BODY.forearm, 0.5, name);
  }
});

test("the trunk leans as it was measured on real riders", () => {
  const between = (name: Position, min: number, max: number) => {
    const { lean } = pose(name);
    assert.ok(lean >= min && lean <= max, `${name} ${lean}`);
  };
  between("touring", 42, 55);
  between("sport", 33, 40);
  between("drops", 23, 32);
  between("aero", 15, 32);
  between("paws", 8, 28);
});

test("the forearms are level when they have to", () => {
  for (const name of ["aero", "paws"] as const) {
    const { elbow, wrist } = pose(name);
    near(elbow.y, wrist.y, 0.5, name);
    assert.ok(elbow.x < wrist.x);
  }
  const { shoulder, elbow, wrist } = pose("aero");
  near(angleAt(shoulder, elbow, wrist), 90, 20);
});

test("the hands are in line with the forearms", () => {
  for (const [bar, place] of Object.entries({ drops, flat, track })) {
    for (const name of Object.keys(POSITIONS) as Position[]) {
      const { pose, grip } = reach(name, place);
      const bent = wristBend(grip, pose.wrist.clone().sub(pose.elbow));
      // The hoods go up less than level forearms would like
      const most = name === "aero" ? 28 : 15;
      assert.ok(bent < most, `${bar}, ${name}: ${bent}`);
    }
  }
});

test("the elbows go down, and never to the front", () => {
  for (const name of ["touring", "sport", "drops"] as const) {
    const { shoulder, elbow, wrist } = pose(name);
    const t = (elbow.x - shoulder.x) / (wrist.x - shoulder.x);
    const straight = shoulder.y + t * (wrist.y - shoulder.y);
    assert.ok(elbow.y < straight, name);
  }
});

test("the foot stays on the pedal, with a leg which is never straight", () => {
  const [behind, above] = BODY.seat;
  const hip = SADDLE.clone().add(v3(-behind, above, BODY.hip));
  const knees = Array.from({ length: 360 }, (_, i) => {
    const { p, foot } = pedal((i * Math.PI) / 180);
    const leg = poseLeg(hip, p, foot, 1);
    near(leg.hip.distanceTo(leg.knee), BODY.thigh, 0.01);
    near(leg.knee.distanceTo(leg.ankle), BODY.shin, 0.01);
    const sole = v3(BODY.ankle[0], -BODY.ankle[1] - SOLE)
      .applyAxisAngle(v3(0, 0, 1), leg.foot)
      .add(leg.ankle);
    near(sole.distanceTo(p), 0, 0.01);
    assert.ok(leg.knee.x > (hip.x + leg.ankle.x) / 2, "the knee is in front");
    return 180 - angleAt(leg.hip, leg.knee, leg.ankle);
  });
  const [least, most] = [Math.min(...knees), Math.max(...knees)];
  assert.ok(least > 18 && least < 42, `${least}`);
  assert.ok(most > 95 && most < 120, `${most}`);
});

test("the fingers go around every bar, without going through it", () => {
  for (const [name, { holds }] of Object.entries({ drops, flat, track })) {
    const curve = curveThrough(holds.half.map((p) => v3(...p)));
    const points = curve.getSpacedPoints(400);
    for (const hands of HANDS) {
      // The hoods have their own shape, and the forearms hold nothing
      if (hands === "paws") continue;
      if (holds.lever && hands !== "tops" && hands !== "drops") continue;
      const { fingers, wrist } = gripOf(
        holds,
        hands,
      )(v3(0.9, -0.4).normalize());
      for (const p of fingers.flat()) {
        const far = Math.min(...points.map((q) => q.distanceTo(p)));
        const text = `${name}, ${hands}: ${far}`;
        assert.ok(far > holds.radius + 2 && far < holds.radius + 24, text);
      }
      const back = Math.min(...points.map((q) => q.distanceTo(wrist)));
      assert.ok(back > 45, `${name}, ${hands}: the wrist, ${back}`);
    }
  }
});

test("a rider is on the bike, then leaves it", () => {
  const rider = new Rider(m);
  const contacts = { saddle: SADDLE, bar: drops, center: BAR };
  for (const hands of HANDS) {
    rider.build({ height: 1700, hands, lean: 40 }, contacts, pedal);
    assert.equal(rider.nodes.length, 8);
    assert.ok(rider.posture);
    rider.traverse((o) => {
      const { geometry } = o as { geometry?: { attributes: object } };
      if (!geometry) return;
      const { position } = geometry.attributes as {
        position: { array: Float32Array };
      };
      assert.ok(position.array.every(Number.isFinite), hands);
    });
  }
  rider.build(null, null, pedal);
  assert.equal(rider.nodes.length + rider.children.length, 0);
  assert.equal(rider.posture, null);
});

test("the height suits the saddle, or stays close to it", () => {
  near(fittedHeight(741), REFERENCE / 10, 1);
  const rider = usualRider();
  assert.equal(riderHeight(rider, 741), fittedHeight(741));
  const [min, max] = heightLimits(741);
  assert.equal(riderHeight({ ...rider, height: 120 }, 741), min);
  assert.equal(riderHeight({ ...rider, height: 240 }, 741), max);
});

test("the usual positions are recognised", () => {
  for (const name of Object.keys(POSITIONS) as Position[]) {
    const rider = { ...usualRider(), ...POSITIONS[name] };
    assert.equal(positionOf(rider), name);
  }
  assert.equal(positionOf({ ...usualRider(), lean: 33 }), null);
});
