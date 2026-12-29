import * as THREE from "three";
import { along, type BikeGeometry, type Point } from "../../geometry.ts";
import { artwork } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { createSaddle } from "../road/cockpit.ts";
import { barrel, box, carve, melt, sculpt } from "../sculpt.ts";
import { at, v3 } from "../shapes.ts";
import { addMesh, aligned, curve, lathe, line, sweep } from "../tubes.ts";
import { LABEL } from "./artwork.ts";
import { POST_RADIUS } from "./frame.ts";

/** Clamp of the saddle, behind the axis of the seat tube */
const SETBACK = 20;
/** From the rails to the top of the saddle */
const SADDLE_HEIGHT = 49;
/** The satin head starts that far below the rails */
const HEAD = 52;

/** rails: their height along the seat tube */
function clampPosition(rails: number, g: BikeGeometry): Point {
  const { x, y } = along(g.bb, g.seatAxis, rails);
  return { x: x - SETBACK, y };
}

/** Top of the saddle, above its clamp */
export function lookSaddlePosition(rails: number, g: BikeGeometry): Point {
  const { x, y } = clampPosition(rails, g);
  return { x, y: y + SADDLE_HEIGHT };
}

/** Shape of a longer and flatter saddle than the one of the road bike */
function stretched(x: number, y: number): [number, number] {
  const nose = Math.max(0, x - 30);
  // Thinner from below, away from the clamp
  const shell = Math.min(1, Math.max(0, (y + 36) / 14));
  return [x + 0.3 * nose, y - shell * (0.32 * y + 0.04 * Math.max(0, x))];
}

/** Black saddle on black rails, its origin is on its top above the clamp */
export function createLookSaddle(m: Materials): THREE.Group {
  const saddle = createSaddle(
    { ...m, alloy: m.anodized, steel: m.black },
    false,
  );
  saddle.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  const inverse = new THREE.Matrix4();
  saddle.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (object instanceof THREE.InstancedMesh) {
      const matrix = new THREE.Matrix4();
      for (let i = 0; i < object.count; i++) {
        object.getMatrixAt(i, matrix);
        p.setFromMatrixPosition(matrix);
        [p.x, p.y] = stretched(p.x, p.y);
        object.setMatrixAt(i, matrix.setPosition(p));
      }
      return;
    }
    const position = object.geometry.getAttribute("position");
    inverse.copy(object.matrixWorld).invert();
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
      [p.x, p.y] = stretched(p.x, p.y);
      p.applyMatrix4(inverse);
      position.setXYZ(i, p.x, p.y, p.z);
    }
  });
  return saddle;
}

const RAIL = 3.5;
/** Half distance between the rails on the clamp */
const RAILS = 22;
/** The two bolts of the clamp, on both sides of its middle */
const BOLT = 14;

/** Cradle on the head, and a narrow yoke over the rails at each bolt */
function addClamp(
  group: THREE.Object3D,
  { black, anodized }: Materials,
  clamp: THREE.Vector3,
): void {
  const part = new THREE.Group();
  const rails = [1, -1].map((s) =>
    barrel([-90, 0, s * RAILS], [90, 0, s * RAILS], RAIL, 0.1),
  );
  const arms = (x: number, y: number, half: number) =>
    [1, -1].map((s) =>
      barrel([x - half, y, s * RAILS], [x + half, y, s * RAILS], 5.4, 1),
    );
  const cradle = carve(
    0.6,
    melt(
      4,
      ...arms(0, -1, 19.5),
      box([0, -4.2, 0], [19.5, 2.4, RAILS], 1.4),
      // Foot, in the hollow of the head
      box([0, -9, 0], [17, 5, 8.5], 2.5),
    ),
    ...rails,
    box([0, 20.4, 0], [90, 20, 60], 0.1),
  );
  addMesh(part, sculpt(cradle, [-23, -17, -30, 23, 3, 30], 0.9), black);
  for (const x of [-BOLT, BOLT]) {
    const yoke = carve(
      0.6,
      melt(4, ...arms(x, 1, 4.6), box([x, 4.4, 0], [4.6, 2.2, RAILS], 1.2)),
      ...rails,
      box([0, -20.4, 0], [90, 20, 60], 0.1),
    );
    addMesh(part, sculpt(yoke, [x - 8, -3, -30, x + 8, 10, 30], 0.8), black);
    addMesh(part, sweep(line(v3(x, -14), v3(x, 8)), 2.5), anodized);
    const nut = lathe(
      [
        [0, 0],
        [4.4, 0],
        [4.4, 3.2],
        [0, 3.2],
      ],
      6,
    );
    addMesh(part, aligned(nut, v3(x, 6.4), v3(0, 1)), anodized);
  }
  part.position.copy(clamp);
  group.add(part);
}

/** Round post, whose head is bent backwards under the rails */
export function createLookSeatpost(
  m: Materials,
  rails: number,
  g: BikeGeometry,
): THREE.Group {
  const { crank, bareCarbon, black } = m;
  const group = new THREE.Group();
  const clamp = clampPosition(rails, g);
  /** On the axis of the seat tube, at a height from the rails */
  const onAxis = (y: number) =>
    v3(clamp.x + SETBACK + (y * g.seatAxis.x) / g.seatAxis.y, clamp.y + y);
  const start = at(along(g.j, g.seatAxis, -40));
  const joint = onAxis(-HEAD);
  addMesh(group, sweep(line(start, joint), POST_RADIUS, { sides: 48 }), crank);
  const bend = (x: number, y: number) => v3(clamp.x + x, clamp.y + y);
  const path = curve(
    [
      onAxis(-HEAD - 6),
      onAxis(-HEAD),
      onAxis(-HEAD + 12).add(v3(-0.6, 0)),
      bend(23, -30),
      bend(12, -20.5),
      bend(-3, -16.6),
      bend(-20, -16),
    ],
    40,
  );
  const { lerp, smoothstep } = THREE.MathUtils;
  addMesh(
    group,
    sweep(
      path,
      (t) => {
        const bent = smoothstep(t, 0.1, 0.85);
        // Closed by a rounded end
        const end = Math.sqrt(1 - Math.max(0, (t - 0.9) / 0.1) ** 2 * 0.8);
        const across = lerp(POST_RADIUS + 0.25, 14.5, bent);
        const deep = lerp(POST_RADIUS + 0.25, 7.6, bent);
        return [across * end, deep * end];
      },
      { sides: 48, roundness: 0.92 },
    ),
    bareCarbon,
  );

  addClamp(group, m, at(clamp));
  // Rear bolt of the clamp, which comes out below the head
  const bolt = lathe([
    [0, 0],
    [4.6, 0],
    [4.6, 9],
    [3.4, 9.6],
    [2, 9.6],
    [2, 7.5],
    [0, 7.5],
  ]);
  addMesh(group, aligned(bolt, bend(-BOLT, -22), v3(0, -1)), black);

  // Upwards, on both sides
  const up = v3(g.seatAxis.x, g.seatAxis.y);
  const forward = v3(g.seatAxis.y, -g.seatAxis.x);
  const middle = joint.clone().addScaledVector(up, -33);
  for (const side of [1, -1]) {
    group.add(
      artwork(
        LABEL,
        (x, y) => {
          const r = POST_RADIUS + 0.15;
          const a = y / r;
          return middle
            .clone()
            .addScaledVector(up, x)
            .addScaledVector(forward, -side * r * Math.sin(a))
            .add(v3(0, 0, side * r * Math.cos(a)));
        },
        12.5,
        55,
      ),
    );
  }
  return group;
}
