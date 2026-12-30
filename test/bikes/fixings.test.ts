import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { skinRequest } from "../../src/bike/bike.ts";
import { createMaterials } from "../../src/bike/materials.ts";
import { ROAD_MODELS } from "../../src/bike/road-models.ts";
import { BOLTS } from "../../src/bike/road/caliper-parts.ts";
import { FrontDerailleurView } from "../../src/bike/road/derailleurs.ts";
import { createRoadFrame } from "../../src/bike/road/frame.ts";
import { REAR_ROTOR_Z } from "../../src/bike/road/rotors.ts";
import {
  MOUNT,
  PISTON,
  REAR_BOLT_Z,
  toGeometry,
  unit,
} from "../../src/bike/road/skins.ts";
import { v3 } from "../../src/bike/shapes.ts";
import { skinsOf } from "../../src/bike/skins.ts";
import { usualCockpit } from "../../src/cockpit.ts";
import { along, computeGeometry } from "../../src/geometry.ts";
import { GROUPSETS, roadParts } from "../../src/groupsets.ts";
import { PRESETS, startState } from "../../src/presets.ts";
import { canvases } from "../canvas.ts";

/* How the disc brakes and the front derailleurs are held by the frames */

canvases();
const m = createMaterials();
const both = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const DOUBLES = GROUPSETS.filter(({ chainLine }) => chainLine.length > 1);

const cast = (o: THREE.Object3D, from: THREE.Vector3, dir: THREE.Vector3) =>
  new THREE.Raycaster(from, dir.clone().normalize()).intersectObject(o, true);

function* points(o: THREE.Object3D): Generator<THREE.Vector3> {
  const meshes: THREE.Mesh[] = [];
  o.updateMatrixWorld(true);
  o.traverse((c) => {
    if (c instanceof THREE.Mesh) meshes.push(c);
  });
  for (const { geometry, matrixWorld } of meshes) {
    const position = geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i++)
      yield v3().fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
  }
}

for (const preset of [
  undefined,
  ...PRESETS.filter(({ style }) => style === "road"),
]) {
  const name = preset?.name ?? "custom bike";
  const key = preset?.model ?? "custom";
  const real = key === "custom" ? undefined : (ROAD_MODELS as any)[key];
  const { params, paint } = startState("road", preset).bikes.road;
  const g = computeGeometry(params);
  const spec: any = {
    style: "road",
    model: key,
    params,
    geometry: g,
    paint,
    cockpit: usualCockpit("road", key as any),
  };
  const skins: any = skinsOf(skinRequest(spec)!);

  if (!real?.rimBrakes) {
    test(`the rear caliper is screwed through the stay, ${name}`, () => {
      const skin = new THREE.Mesh(toGeometry(skins.frame), both);
      const frame: THREE.Object3D = real
        ? real.frame(m, g, skins, "shimano")
        : createRoadFrame(m, g, skins.frame, "shimano");
      frame.updateMatrixWorld(true);
      const dir = unit(g.r, g.bb);
      const up = v3(-dir.y, dir.x);
      const place = (x: number, y: number, z: number) => {
        const p = along(
          along(g.r, dir, PISTON.x + x),
          { x: up.x, y: up.y },
          MOUNT + y,
        );
        return v3(p.x, p.y, REAR_ROTOR_Z + z);
      };
      for (const x of BOLTS) {
        // No gap under the feet, all across them
        for (const dz of [-3, 0, 4, 7]) {
          const [top] = cast(
            skin,
            place(x, 5, REAR_BOLT_Z + dz),
            up.clone().negate(),
          );
          const y = 5 - top.distance;
          assert.ok(y > -0.75 && y < 1.6, `foot ${x} ${dz}: ${y}`);
        }
        // The head of the screw is seen from below, right on the stay
        const from = place(x, -70, REAR_BOLT_Z);
        const [head] = cast(frame, from, up);
        const [under] = cast(skin, from, up);
        const { material } = head.object as THREE.Mesh;
        assert.ok(material === m.steel || material === m.pit, `screw ${x}`);
        const out = under.distance - head.distance;
        assert.ok(out > 1 && out < 6, `screw ${x}: ${out}`);
        // Its washer lies on it
        for (const [dx, dz] of [
          [4, 0],
          [-4, 0],
          [0, 4],
          [0, -4],
        ]) {
          const [side] = cast(skin, place(x + dx, -70, REAR_BOLT_Z + dz), up);
          const gap = side.distance - under.distance;
          assert.ok(Math.abs(gap) < 1.8, `washer ${x}: ${gap}`);
        }
      }
    });
  }

  test(`the front derailleurs are bolted to their hanger, ${name}`, () => {
    const skin = new THREE.Mesh(toGeometry(skins.frame), both);
    const axis = v3(g.seatAxis.x, g.seatAxis.y);
    const ahead = v3(axis.y, -axis.x);
    const braze = real?.braze;
    for (const { id, usual } of DOUBLES) {
      const parts = roadParts({ groupset: id, ...usual });
      const view: any = new FrontDerailleurView(m, parts, g, {
        braze: braze && ((height: number) => braze(g, height)),
        tube: real?.seatTube,
        from: real?.frontWire?.(g),
      });
      const { mount, hidden } = view.model;
      const height = mount.dot(axis);
      // It follows the tube on which it is
      if (braze) {
        const center = v3(g.bb.x, g.bb.y, 60).addScaledVector(axis, height);
        const [side] = cast(skin, center, v3(0, 0, -1));
        const { width } = braze(g, height);
        assert.ok(Math.abs(60 - side.distance - width) < 0.6, id);
      }
      view.updateMatrixWorld(true);
      if (!hidden) {
        const [bolt] = cast(
          view,
          mount.clone().addScaledVector(ahead, 60),
          ahead.clone().negate(),
        );
        const { material } = bolt.object as THREE.Mesh;
        assert.ok(material === m.steel || material === m.pit, id);
        // Up to the body, right behind the tab
        const [body] = cast(
          view.model,
          mount.clone().addScaledVector(ahead, 60),
          ahead.clone().negate(),
        );
        assert.ok(Math.abs(body.distance - 60) < 1, `${id} ${body.distance}`);
      }
      // The cage moves below it
      const hanger = [...points(view.hanger)];
      for (const { z } of parts.chainrings) {
        view.move(z);
        let gap = Infinity;
        const cage = [...points(view.model.joints[0])].filter(
          (p) => p.dot(axis) > height - 22,
        );
        for (const p of cage)
          for (const q of hanger) gap = Math.min(gap, p.distanceToSquared(q));
        assert.ok(gap > 0.5, `${id}: ${Math.sqrt(gap)} mm from the cage`);
      }
    }
  });
}
