import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { COLLAR_MOUNT, SEAT, TILT } from "../../src/bike/road/mount.ts";
import { cockpitRules } from "../../src/cockpit.ts";
import { BIKES } from "./cockpit-helpers.ts";
import { onBike } from "./levers-helpers.ts";

/** Out of the mount, which holds the round base of the computer */
const BASE = 2.5;

/** Each vertex of an object, but for a part of it */
function visit(
  object: THREE.Object3D,
  except: THREE.Object3D | null,
  check: (p: THREE.Vector3) => void,
): void {
  object.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  const look = (o: THREE.Object3D) => {
    if (o === except) return;
    const { geometry } = o as THREE.Mesh;
    if (geometry) {
      const position = geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < position.count; i++)
        check(p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld));
    }
    o.children.forEach(look);
  };
  look(object);
}

for (const bike of BIKES.filter(({ style }) => style === "road")) {
  test(`the computer is on the bar of the ${bike.name}, clear of it`, () => {
    for (const kind of cockpitRules("road", bike.model).kinds) {
      const build = onBike(bike, kind);
      const { content } = build("shimano-105");
      content.updateMatrixWorld(true);
      const computer = content.getObjectByName("computer")!;
      const toComputer = computer.matrixWorld.clone().invert();
      const box = new THREE.Box3();
      visit(computer, null, (p) =>
        box.expandByPoint(p.applyMatrix4(toComputer)),
      );
      // The size which Garmin gives
      const size = box.getSize(new THREE.Vector3());
      for (const [axis, length] of [
        ["x", 73],
        ["y", 21],
        ["z", 49],
      ] as const)
        assert.ok(Math.abs(size[axis] - length) < 1, `${axis} ${size[axis]}`);

      // Its front is higher: the rain does not stay on the screen
      const front = new THREE.Vector3(1).transformDirection(
        computer.matrixWorld,
      );
      assert.ok(Math.abs(front.y - Math.sin(TILT)) < 0.001, `${front.y}`);
      assert.ok(front.x > 0 && Math.abs(front.z) < 0.001);

      box.min.y += BASE;
      box.expandByScalar(0.1);
      visit(content, computer, (p) =>
        assert.ok(
          !box.containsPoint(p.applyMatrix4(toComputer)),
          `${kind}: ${p.toArray()}`,
        ),
      );

      // The housings and the hoses pass beside the collar
      if (kind === "integrated") continue;
      const toBar = SEAT.clone().multiply(toComputer);
      for (const groupset of ["shimano-105", "shimano-tiagra"]) {
        visit(build(groupset).cables(), null, (p) => {
          const { x, y, z } = p.applyMatrix4(toBar);
          const d = COLLAR_MOUNT(x, y, z);
          assert.ok(d > 0, `${kind}, ${groupset}: ${d} at ${[x, y, z]}`);
        });
      }
    }
  });
}
