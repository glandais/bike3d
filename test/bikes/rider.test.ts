import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import * as THREE from "three";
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
import { Folds } from "../../src/bike/rider/mhr/folds.ts";
import { RiderModel } from "../../src/bike/rider/mhr/model.ts";
import { reachBar } from "../../src/bike/rider/reach.ts";
import { type Surface, surfacesOf } from "../../src/bike/rider/surface.ts";
import { type PedalAt, Rider } from "../../src/bike/rider/rider.ts";
import { PEDAL_Z, createTrackPedal } from "../../src/bike/track/drivetrain.ts";
import { SOLES, createShoe } from "../../src/bike/rider/shoes.ts";
import { type Seat, seatOf } from "../../src/bike/rider/seat.ts";
import { Skull } from "../../src/bike/rider/skull.ts";
import { createSaddlePart } from "../../src/bike/seats.ts";
import { CATALOGUE } from "../../src/parts.ts";
import { SADDLES } from "../../src/saddle.ts";
import { v3 } from "../../src/bike/shapes.ts";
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
const file = new URL("../../src/bike/rider/mhr/rider.bin", import.meta.url);
const model = new RiderModel(
  Uint8Array.from(gunzipSync(readFileSync(file))).buffer,
);
/** Of a model which was just loaded */
const LOADED = model.mover.rig.values.slice();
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

/** With the hoods of each brand, which have their own shapes */
const everyBar = {
  ...Object.fromEntries(
    Object.entries(HOODS).map(([name, hood]) => [
      name,
      findBar(createHandlebar(m, null, CUSTOM_BAR, hood))!,
    ]),
  ),
  flat,
  track,
};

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
  between("aero", 12, 32);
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
      const most = name === "aero" ? 30 : 18;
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

test("the palm lies on every bar, with the wrist behind it", () => {
  for (const [name, { holds }] of Object.entries(everyBar)) {
    const { body } = surfacesOf(holds);
    for (const hands of HANDS) {
      // The forearms hold nothing
      if (hands === "paws") continue;
      const { knuckles, wrist } = gripOf(
        holds,
        hands,
      )(v3(0.9, -0.4).normalize());
      const text = `${name}, ${hands}`;
      for (const p of knuckles) {
        const far = body(p);
        assert.ok(far > 10 && far < 55, `${text}: a knuckle, ${far}`);
      }
      assert.ok(body(wrist) > 15, `${text}: the wrist, ${body(wrist)}`);
      const middle = knuckles[1].clone().lerp(knuckles[2], 0.5);
      near(middle.distanceTo(wrist), 82, 3, text);
    }
  }
});

test("a rider is on the bike, then leaves it", () => {
  const rider = new Rider(m);
  const contacts = { saddle: SADDLE, bar: drops, center: BAR };
  for (const hands of HANDS) {
    rider.build({ height: 1700, hands, lean: 40, model }, contacts, pedal);
    assert.equal(rider.nodes.length, 4);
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

const bars = { drops, flat, track };
const SCALES = [0.85, 1, 1.12];

/** Each position, on each bar, for small and tall riders */
function eachPose(run: (text: string, scale: number) => void): void {
  const [behind, above] = BODY.seat;
  for (const [bar, { holds }] of Object.entries(bars)) {
    for (const scale of SCALES) {
      for (const name of Object.keys(POSITIONS) as Position[]) {
        // The bike has the size of its rider, but not the bar
        const hip = SADDLE.clone()
          .add(v3(-behind, above))
          .multiplyScalar(scale);
        const center = BAR.clone().multiplyScalar(scale);
        const at = { holds, center, ...POSITIONS[name], hip, scale };
        const { pose, grip } = reachBar(at);
        model.mover.hold(pose, grip, scale);
        const text = `${bar}, ${name}, ${scale}`;
        const far = (joint: string, p: THREE.Vector3, most: number) => {
          const by = model.mover.joint(joint).distanceTo(p);
          assert.ok(by < most, `${text}: ${joint} is ${by} mm away`);
        };
        far("r_wrist", pose.wrist, 8);
        far("r_lowarm", pose.elbow, 40);
        const hips = pose.hip.clone().setZ(model.mover.joint("r_upleg").z);
        far("r_upleg", hips, 5);
        ["index", "middle", "ring", "pinky"].forEach((finger, i) =>
          far(`r_${finger}1`, grip.knuckles[i], 15),
        );
        run(text, scale);
      }
    }
  }
}

test("the body goes where the position wants it, and no joint is forced", () => {
  const { rig } = model.mover;
  eachPose((text) => {
    rig.data.params.forEach((name, i) => {
      // The model lets the back and the neck bend less than real riders do
      const [min, max] = /^spine\d_rz_flexible$/.test(name)
        ? [-0.31, 0.71]
        : ({ neck_bend: [-0.8, 0.5], head_bend: [-0.55, 0.4] }[name] ??
          rig.data.limits.subarray(2 * i, 2 * i + 2));
      const v = rig.values[i];
      if (name.startsWith("scale")) return;
      assert.ok(v >= min - 1e-4 && v <= max + 1e-4, `${text}: ${name} ${v}`);
    });
    // The left arm is the mirror of the right one
    const [r, l] = [model.mover.joint("r_wrist"), model.mover.joint("l_wrist")];
    near(r.distanceTo(l.setZ(-l.z)), 0, 2, text);
  });
});

test("the back is round, not hollow", () => {
  const { position } = model.geometry.attributes;
  const rider = new Rider(m);
  const contacts = { saddle: SADDLE, bar: drops, center: BAR };
  for (const name of Object.keys(POSITIONS) as Position[]) {
    rider.build({ ...POSITIONS[name], height: 1790, model }, contacts, pedal);
    const hip = model.mover.joint("r_upleg").setZ(0);
    const along = model.mover.joint("r_uparm").setZ(0).sub(hip);
    const long = along.length();
    along.normalize();
    const out = v3(-along.y, along.x);
    /** From the line between the hips and the shoulders to the back, mm */
    const back = (share: number) => {
      let most = -Infinity;
      for (let i = 0; i < position.count; i++) {
        const p = v3().fromBufferAttribute(position, i);
        if (Math.abs(p.z) > 20) continue;
        p.setZ(0).sub(hip);
        if (Math.abs(p.dot(along) - share * long) > 12) continue;
        most = Math.max(most, p.dot(out));
      }
      return most;
    };
    const [low, middle, high] = [back(0.05), back(0.5), back(0.9)];
    const by = middle - (low + high) / 2;
    assert.ok(by > 15, `${name}: ${low}, ${middle}, ${high}`);
  }
});

const FINGERS = ["index", "middle", "ring", "pinky", "thumb"] as const;

/** Vertices of the skin of each finger of the right hand */
const skinOf = new Map(
  FINGERS.map((finger) => {
    const { joints } = model.mover.rig.data;
    const names = ["1", "2", "3", "_null"].map((n) => `r_${finger}${n}`);
    // The first bone of the thumb is in the palm
    if (finger === "thumb") names.shift();
    const all = [...Array(model.geometry.attributes.position.count).keys()];
    const bones = model.arrays.bones;
    return [
      finger,
      all.filter((v) => names.includes(joints[bones[6 * v]])),
    ] as const;
  }),
);

/** From the skin of each finger to a surface, mm: negative inside */
function gaps(surface: Surface, center: THREE.Vector3) {
  model.update();
  const { position } = model.geometry.attributes;
  const p = v3();
  return FINGERS.map((finger) => {
    let least = Infinity;
    for (const v of skinOf.get(finger)!) {
      p.fromBufferAttribute(position, v).sub(center);
      least = Math.min(least, surface(p));
    }
    return { finger, least };
  });
}

test("each finger touches what it holds, without going through it", () => {
  const [behind, above] = BODY.seat;
  for (const [bar, { holds }] of Object.entries(everyBar)) {
    const { all } = surfacesOf(holds);
    for (const scale of SCALES) {
      const hip = SADDLE.clone().add(v3(-behind, above)).multiplyScalar(scale);
      const center = BAR.clone().multiplyScalar(scale);
      for (const name of Object.keys(POSITIONS) as Position[]) {
        const { hands } = POSITIONS[name];
        if (hands === "paws") continue;
        const at = { holds, center, ...POSITIONS[name], hip, scale };
        const { pose, grip } = reachBar(at);
        model.mover.hold(pose, grip, scale);
        for (const { finger, least } of gaps(all, center)) {
          const text = `${bar}, ${name}, ${scale}: ${finger} ${least} mm`;
          // In the drops, the bar is pressed in the web of the thumb, whose
          // skin does not go aside: it is hidden between the thumb and the palm
          const deep = finger !== "thumb" ? 5 : hands === "drops" ? 16 : 7;
          assert.ok(least > -deep, text);
          // On the hoods, the little finger may hang beside the bar
          const onHood = hands === "hoods" || hands === "level";
          const loose = finger === "pinky" && onHood ? 16 : 5;
          assert.ok(least < loose, text);
        }
      }
    }
  }
});

test("no finger is bent more than a real one, nor backwards", () => {
  const { rig } = model.mover;
  eachPose((text) => {
    for (const finger of FINGERS.slice(0, 4)) {
      const bends = [1, 2, 3].map((n) =>
        THREE.MathUtils.radToDeg(rig.values[rig.param[`r_${finger}${n}_rz`]]),
      );
      const [first, second, last] = bends;
      const what = `${text}: ${finger} ${bends.map(Math.round)}`;
      assert.ok(first >= -10.1 && first <= 85, what);
      assert.ok(second >= 5 && second <= 100, what);
      assert.ok(last >= 0 && last <= 60, what);
    }
  });
});

test("the fists touch over the bar, without going through each other", () => {
  for (const [bar, place] of Object.entries(bars)) {
    const { pose, grip } = reach("paws", place);
    model.mover.hold(pose, grip, 1);
    const middle: Surface = ({ z }) => z;
    const least = Math.min(...gaps(middle, v3()).map((gap) => gap.least));
    assert.ok(least > -4 && least < 15, `${bar}: ${least} mm`);
  }
});

test("both feet follow the pedals over a whole turn", () => {
  eachPose((text, scale) => {
    if (!text.startsWith("drops")) return;
    const [behind, above] = BODY.seat;
    const hip = SADDLE.clone().add(v3(-behind, above)).multiplyScalar(scale);
    for (let i = 0; i < 24; i++) {
      for (const side of [0, 1]) {
        const { p, foot } = pedal((i * Math.PI) / 12 + side * Math.PI);
        const z = side ? -1 : 1;
        p.multiplyScalar(scale).setZ(z * 120);
        const at = hip.clone().setZ(z * BODY.hip * scale);
        const leg = poseLeg(at, p, foot, scale);
        model.mover.step(side, leg);
        const name = side ? "l" : "r";
        const ankle = model.mover.joint(`${name}_foot`);
        near(ankle.distanceTo(leg.ankle), 0, 4, `${text}, ankle ${i}`);
        const knee = model.mover.joint(`${name}_lowleg`);
        near(knee.distanceTo(leg.knee), 0, 25, `${text}, knee ${i}`);
        // The hips let the thighs go straight up
        near(knee.z, leg.knee.z, 10, `${text}, knee aside ${i}`);
      }
    }
  });
});

test("a new position is drawn whole, even if the legs move before", () => {
  const { position, normal } = model.geometry.attributes;
  for (const a of [position, normal] as THREE.BufferAttribute[]) {
    model.update();
    model.update(true);
    assert.equal(a.updateRanges.length, 0);
    a.onUploadCallback();
    model.update(true);
    assert.equal(a.updateRanges.length, 1);
    assert.ok(a.updateRanges[0].count < a.array.length);
  }
});

test("a position does not depend on the one before", () => {
  const rider = new Rider(m);
  const { array } = model.geometry.attributes.position;
  const names = Object.keys(POSITIONS) as Position[];
  for (const [text, bar] of Object.entries(bars)) {
    const contacts = { saddle: SADDLE, bar, center: BAR };
    const take = (name: Position, height = 1790) => {
      const spec = { height, ...POSITIONS[name], model };
      rider.build(spec, contacts, pedal);
      return Float32Array.from(array);
    };
    for (const name of names) {
      LOADED.forEach((v, i) => model.mover.rig.set(i, v));
      const alone = take(name, 1789.999);
      for (const before of names) {
        if (before === name) continue;
        take(before, 1600);
        const after = take(name);
        const by = after.reduce(
          (d, v, i) => Math.max(d, Math.abs(v - alone[i])),
          0,
        );
        assert.ok(by < 2, `${text}, ${name} after ${before}: ${by} mm`);
      }
    }
  }
});

test("the straps lie flat on the skin, and the cradle touches the nape", () => {
  const { start, count } = model.geometry.groups[model.layers.indexOf("skin")];
  const skin = model.geometry.index!.array.subarray(start, start + count);
  const { position, place } = model.geometry.attributes;
  const middle = v3(36, 1633);
  const rest = new Skull(place.array, skin, middle);
  const strap = rest.wrap([v3(27, 24, 82), v3(-6, -80, 68)], 1.2);
  strap.path.forEach((p, i) => {
    const over = rest.over(p);
    if (!over || over.high > 3) return;
    assert.ok(over.high > 0.5, `in the skin: ${over.high}`);
    assert.ok(over.out.dot(strap.outs[i]) > 0.85, `on its edge at ${i}`);
  });
  // What the helmet holds follows the head, whatever the neck does
  eachPose((text, scale) => {
    if (scale !== 1) return;
    model.update();
    const back = model.mover.follow("c_head").invert();
    for (let i = 0; i < place.count; i++) {
      const [x, y] = [place.getZ(i) - 36, place.getY(i) - 1633];
      if (y < -45 || Math.abs(place.getX(i)) > 95 || x > 10) continue;
      const at = new THREE.Vector3()
        .fromBufferAttribute(position as THREE.BufferAttribute, i)
        .applyMatrix4(back);
      const by = at.distanceTo(v3(x + 36, y + 1633, -place.getX(i)));
      assert.ok(by < 4, `${text}: the skull slides by ${by} mm`);
    }
  });
});

test("the shoes suit the pedals, and stand on them", () => {
  for (const kind of ["road", "gravel", "plain"] as const) {
    const boxes = ([1, -1] as const).map((side) => {
      const shoe = createShoe(m, kind, side);
      shoe.traverse((o) => {
        const { geometry } = o as THREE.Mesh;
        if (!geometry) return;
        assert.ok(
          [...geometry.attributes.position.array].every(Number.isFinite),
          `${kind}: ${o.id}`,
        );
      });
      return new THREE.Box3().setFromObject(shoe);
    });
    const [right, left] = boxes;
    // Size 43, and as wide on both feet
    near(right.max.x - right.min.x, 283, 6, kind);
    near(right.max.z, -left.min.z, 0.5, kind);
    near(right.min.z, -left.max.z, 0.5, kind);
    // Away from the crank arm, which is 50 mm from the middle of the shoe
    assert.ok(right.min.z > -50, `${kind}: ${right.min.z}`);
    // The cleat goes down to the pedal, 10 mm above its axle
    const lowest = -BODY.ankle[1] - SOLES[kind];
    const over = right.min.y - lowest;
    assert.ok(over > 6 && over < 12, `${kind}: ${over}`);
  }
});

test("the shoe lies on the cage of a toe clip pedal, inside its strap", () => {
  const points = (o: THREE.Object3D) => {
    const out: THREE.Vector3[] = [];
    o.updateMatrixWorld(true);
    o.traverse((mesh) => {
      const { position } = (mesh as THREE.Mesh).geometry?.attributes ?? {};
      for (let i = 0; i < (position?.count ?? 0); i++) {
        const p = new THREE.Vector3().fromBufferAttribute(position, i);
        out.push(p.applyMatrix4(mesh.matrixWorld));
      }
    });
    return out;
  };
  // Both around the axle, in the middle of the pedal
  const shoe = points(createShoe(m, "plain", 1)).map((p) =>
    p.sub(v3(BODY.ankle[0], -BODY.ankle[1] - SOLES.plain)),
  );
  const pedal = points(createTrackPedal(m).view).map((p) =>
    p.sub(v3(0, 0, PEDAL_Z)),
  );
  const most = (all: THREE.Vector3[], x: number, by: 1 | -1) =>
    Math.max(
      ...all
        .filter((p) => Math.abs(p.x - x) < 3 && Math.abs(p.z) < 14)
        .map((p) => by * p.y),
    );
  const cage = 11.5;
  for (const x of [-32, 32]) near(-most(shoe, x, -1), cage, 0.5, `${x}`);
  // The clip passes over the toes, and in front of them
  assert.ok(most(pedal, 32, 1) > most(shoe, 32, 1));
  assert.ok(most(pedal, 13, 1) > most(shoe, 13, 1));
  const front = (all: THREE.Vector3[]) => Math.max(...all.map((p) => p.x));
  assert.ok(front(pedal) - front(shoe) > 5);
});

test("neither the skin nor the cloth is torn", () => {
  const { position, normal } = model.geometry.attributes;
  const index = model.geometry.index!;
  const rest = model.geometry.attributes.place;
  const long = (a: THREE.BufferAttribute, i: number, j: number) =>
    new THREE.Vector3()
      .fromBufferAttribute(a, i)
      .distanceTo(new THREE.Vector3().fromBufferAttribute(a, j));
  eachPose((text, scale) => {
    if (scale !== 1) return;
    model.update();
    assert.ok([...position.array].every(Number.isFinite), text);
    assert.ok([...normal.array].every(Number.isFinite), text);
    let torn = 0;
    for (let t = 0; t < index.count; t++) {
      const [i, j] = [index.getX(t), index.getX(t % 3 < 2 ? t + 1 : t - 2)];
      const before = long(rest as THREE.BufferAttribute, i, j);
      const now = long(position as THREE.BufferAttribute, i, j);
      // The armpits stretch a lot when the forearms lie on the bar
      if (now > 4 * before + 30) torn++;
    }
    assert.equal(torn, 0, `${text}: ${torn} edges`);
  });
});

test("the skin folds behind the knees without a tangle", () => {
  const { position, normal, place } = model.geometry.attributes;
  const index = model.geometry.index!;
  const read = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) =>
    [0, 1, 2].map(() => new THREE.Vector3()).map((v) => ({ a, v }));
  const [p, n] = [read(position), read(normal)];
  const behind: number[] = [];
  for (let t = 0; t < index.count; t += 3) {
    const i = index.getX(t);
    const [y, z] = [place.getY(i), place.getZ(i)];
    if (y > 400 && y < 540 && z < -20) behind.push(t);
  }
  assert.ok(behind.length > 200);
  const face = new THREE.Vector3();
  let tangled = 0;
  const { pose: upper, grip } = reach("sport");
  model.mover.hold(upper, grip, 1);
  for (let turn = 0; turn < 360; turn += 15) {
    [1, -1].forEach((side, i) => {
      const at = pedal((turn * Math.PI) / 180 + i * Math.PI);
      const hip = upper.hip.clone().setZ(side * BODY.hip);
      const place = at.p.setZ(side * at.p.z);
      model.mover.step(i, poseLeg(hip, place, at.foot, 1));
    });
    model.update();
    const over = behind.filter((t) => {
      for (let k = 0; k < 3; k++) {
        for (const { a, v } of [p[k], n[k]])
          v.fromBufferAttribute(a, index.getX(t + k));
      }
      const [a, b, c] = p.map(({ v }) => v);
      face.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      // Its corners are lit as the faces around it
      return n.some(({ v }) => face.dot(v) < 0.3);
    });
    tangled += over.length;
  }
  // The calf touches the thigh when the knee is the most bent. The joints alone
  // would turn over 12 faces on average, on both legs
  assert.ok(tangled / 24 < 8, `${tangled / 24} faces`);
});

test("the back of the knee keeps its flesh", () => {
  const { place } = model.geometry.attributes;
  const rest = Float32Array.from(place.array, (v) => v / 10);
  const p = rest.slice();
  new Folds(rest, Uint32Array.from(model.geometry.index!.array), 17414).smooth(
    p,
    1,
  );
  const moved = Array.from({ length: p.length / 3 }, (_, i) =>
    Math.hypot(...[0, 1, 2].map((c) => 10 * (p[3 * i + c] - rest[3 * i + c]))),
  ).filter((d) => d > 0);
  moved.sort((a, b) => a - b);
  assert.ok(moved.length > 200);
  assert.ok(moved[moved.length >> 1] < 4, `${moved[moved.length >> 1]} mm`);
  // Neither the knee cap nor the cloth moves
  for (let i = 0; i < p.length / 3; i++) {
    if (rest[3 * i + 2] > 1 || rest[3 * i + 1] > 57)
      assert.equal(p[3 * i + 1], rest[3 * i + 1]);
  }
});

test("the shade of the body comes from a whole turn, and nothing moves", () => {
  const rider = new Rider(m);
  const contacts = { saddle: SADDLE, bar: drops, center: BAR };
  const spec = { ...POSITIONS.sport, height: REFERENCE, model };
  rider.build(spec, contacts, pedal);
  const { position } = model.geometry.attributes;
  const before = Float32Array.from(position.array);
  const sport = rider.bending!.key;
  const copies = rider.turnOfBody();
  position.array.forEach((v, i) => {
    if (Math.abs(v - before[i]) > 0.01) assert.fail(`${i}: ${v}`);
  });
  const texts = copies.map(({ attributes }) =>
    [...attributes.position.array.slice(0, 300)].join(),
  );
  assert.equal(new Set(texts).size, copies.length);
  for (const copy of copies) {
    assert.equal(copy.attributes.position.count, position.count);
    // To throw them away leaves the body on the graphics card
    assert.notEqual(copy.index, model.geometry.index);
    assert.notEqual(copy.attributes.position, position);
  }
  // Another position has another shade
  rider.build({ ...spec, ...POSITIONS.aero }, contacts, pedal);
  assert.notEqual(rider.bending!.key, sport);
});

test("the rider sits on every saddle, not in it", () => {
  const rider = new Rider(m);
  const { position } = model.geometry.attributes;
  /** Vertices which are inside, and the deepest one */
  const inside = (shape: Seat, at: THREE.Vector3) => {
    let [count, most] = [0, 0];
    for (let i = 0; i < position.count; i++) {
      const p = v3().fromBufferAttribute(position, i).sub(at);
      const left = shape.width(p.x) - Math.abs(p.z);
      const deep = shape.top(p.x, p.z) - p.y;
      if (left <= 1 || deep <= 1 || deep > 60) continue;
      count++;
      most = Math.max(most, Math.min(left, deep));
    }
    return { count, most };
  };
  for (const name of CATALOGUE.saddle) {
    const shape = seatOf(createSaddlePart(m, name))!;
    // It is as high as its rules tell, and as wide as a saddle
    near(shape.top(-SADDLES[name].setback, 20), SADDLES[name].above, 8, name);
    near(shape.width(-85), 70, 8, name);
    const at = SADDLE.clone().sub(v3(0, SADDLES[name].above));
    for (const position of ["touring", "aero"] as const) {
      for (const height of [1650, 1790, 1950]) {
        const spec = { ...POSITIONS[position], height, model };
        const contacts = { saddle: SADDLE, bar: drops, center: BAR };
        rider.build(spec, { ...contacts, seat: { shape, at } }, pedal);
        for (let turn = 0; turn < 4; turn++) {
          rider.pedal(
            [1, -1].map((side, i) => {
              const { p, foot } = pedal((turn / 2 + i) * Math.PI);
              return { p: p.setZ(side * p.z), foot };
            }),
          );
          const { count, most } = inside(shape, at);
          const text = `${name}, ${position}, ${height}: ${count}, ${most} mm`;
          assert.ok(count < 10 && most < 4, text);
        }
      }
    }
  }
  model.seat = null;
});
