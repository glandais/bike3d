import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { Materials } from "../materials.ts";
import { v3 } from "../shapes.ts";
import {
  addMesh,
  aligned,
  curve,
  lathe,
  line,
  plate,
  rounded,
  sweep,
} from "../tubes.ts";

/** Radius of the quill and of the extension of the stem */
const STEM = 11.1;
/** Height of the angle of the stem above the head tube */
const STEM_TOP = 62;
const EXTENSION = 108;
/** Of the extension below the horizontal, in degrees */
const SLOPE = 9;

/** Half of a track drop bar: forward, up and sideways from the stem */
const DROPS: [number, number, number][] = [
  [0, 0, 0],
  [0, 0, 42],
  [3, 0, 80],
  [16, -3, 118],
  [40, -13, 150],
  [66, -34, 174],
  [83, -64, 188],
  [84, -96, 195],
  [67, -126, 199],
  [37, -144, 202],
  [0, -150, 204],
  [-60, -153, 206],
];

/** Quill and extension of the stem, welded with an angle outside */
function stemBody(
  bottom: THREE.Vector3,
  corner: THREE.Vector3,
  end: THREE.Vector3,
): THREE.BufferGeometry {
  const up = corner.clone().sub(bottom).normalize();
  const out = end.clone().sub(corner).normalize();
  const bend = up.angleTo(out);
  const radius = STEM + 2;
  const tangent = radius * Math.tan(bend / 2);
  const inside = up.clone().addScaledVector(out, -up.dot(out)).negate();
  inside.copy(out).addScaledVector(up, -out.dot(up)).normalize();
  const centre = corner
    .clone()
    .addScaledVector(up, -tangent)
    .addScaledVector(inside, radius);
  const path = [bottom.clone()];
  const outer = [STEM];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const a = (bend * i) / steps;
    path.push(
      centre
        .clone()
        .addScaledVector(inside, -radius * Math.cos(a))
        .addScaledVector(up, radius * Math.sin(a)),
    );
    // Between the round bend and the sharp corner of the two tubes
    const sharp = (radius + STEM) / Math.cos(Math.min(a, bend - a)) - radius;
    outer.push(THREE.MathUtils.lerp(STEM, sharp, 0.3));
  }
  path.push(end.clone());
  outer.push(STEM);
  const last = path.length - 1;
  return sweep(
    path,
    (t, angle) => [
      STEM,
      Math.sin(angle) < 0 ? outer[Math.round(t * last)] : STEM,
    ],
    { sides: 40 },
  );
}

/** Clamp of the bar with its bolt below, around the z axis */
function stemClamp(): THREE.BufferGeometry {
  const shape = rounded([
    [-17, 8, 14],
    [-8, 17, 14],
    [9, 17, 14],
    [17, 8, 14],
    [17.5, -10, 16],
    [12, -30, 6],
    [2, -30, 6],
    [-15, -12, 16],
  ]);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 18,
    bevelThickness: 10,
    bevelSize: 5,
    bevelOffset: -5,
    bevelSegments: 6,
    curveSegments: 8,
  }).translate(0, 0, -9);
  // Thinner around the bolt
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const thin = THREE.MathUtils.smoothstep(-position.getY(i), 6, 28);
    position.setZ(i, position.getZ(i) * (1 - 0.42 * thin));
  }
  geometry.deleteAttribute("uv");
  return toCreasedNormals(geometry, 1);
}

/** Quill stem, drop bar and its leather tape, above the head tube */
export function addCockpit(
  frame: THREE.Object3D,
  headTop: THREE.Vector3,
  steerUp: THREE.Vector3,
  materials: Materials,
): void {
  const { silver, brushed, black, leather, chrome } = materials;
  const above = (s: number) => headTop.clone().addScaledVector(steerUp, s);
  const slope = THREE.MathUtils.degToRad(SLOPE);
  const forward = v3(Math.cos(slope), -Math.sin(slope));
  const corner = above(STEM_TOP);
  const bar = corner.clone().addScaledVector(forward, EXTENSION);
  addMesh(
    frame,
    stemBody(above(14), corner, bar.clone().addScaledVector(forward, -10)),
    silver,
  );
  addMesh(
    frame,
    stemClamp().rotateZ(-slope).translate(bar.x, bar.y, 0),
    silver,
  );
  // Top of the quill, with the well of the expander bolt
  const head = STEM + 0.6;
  const quillTop = STEM + 4;
  addMesh(
    frame,
    aligned(
      lathe(
        [
          [head, -26],
          [head, quillTop - 1.6],
          [head - 1.6, quillTop],
          [7.4, quillTop],
          [6.8, quillTop - 0.6],
          [6.8, quillTop - 5],
          [0, quillTop - 5],
        ],
        48,
      ),
      corner,
      steerUp,
    ),
    silver,
  );
  // Bolts of the clamp and of the expander, both with a hexagonal hole
  const bolt = (r: number) =>
    lathe(
      [
        [r, -3],
        [r, 1],
        [r - 0.6, 1.8],
        [r * 0.55, 1.8],
        [r * 0.55, 0.4],
        [0, 0.4],
      ],
      24,
    );
  const low = bar.clone().add(v3(15.5 - 3, -21));
  addMesh(frame, aligned(bolt(5.2), low, forward), chrome);
  const expander = corner.clone().addScaledVector(steerUp, quillTop - 3.2);
  addMesh(frame, aligned(bolt(6.2), expander, steerUp), chrome);
  for (const [p, axis, r] of [
    [low, forward, 5.2],
    [expander, steerUp, 6.2],
  ] as const) {
    const hexagon = Array.from({ length: 6 }, (_, i) => {
      const a = (i * Math.PI) / 3;
      return new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(
        r * 0.56,
      );
    });
    const shape = new THREE.Shape(hexagon);
    const socket = new THREE.ShapeGeometry(shape);
    socket.deleteAttribute("uv");
    socket.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), axis),
    );
    const at = p.clone().addScaledVector(axis, 0.5);
    addMesh(frame, socket.translate(at.x, at.y, at.z), black);
  }
  addMesh(
    frame,
    plate(
      rounded([
        [-0.7, -30, 0],
        [0.7, -30, 0],
        [0.7, -14, 0],
        [-0.7, -14, 0],
      ]),
      -12,
      12,
      0.1,
    )
      .rotateZ(-slope)
      .translate(bar.x + 1, bar.y, 0),
    black,
  );

  const across = { ref: v3(1), sides: 18 };
  // Thick sleeve in the middle of the bar, with knurls at the clamp
  addMesh(
    frame,
    sweep(line(bar.clone().setZ(-58), bar.clone().setZ(58)), 13.1, across),
    silver,
  );
  const knurls = 48;
  addMesh(
    frame,
    sweep(
      line(bar.clone().setZ(-25), bar.clone().setZ(25)),
      (_, a) => {
        const r = Math.round((a * knurls) / Math.PI) % 2 ? 13.6 : 13.1;
        return [r, r];
      },
      { ref: v3(1), sides: 2 * knurls },
    ),
    brushed,
  );

  for (const side of [1, -1]) {
    const path = curve(
      DROPS.map(([x, y, z]) => bar.clone().add(v3(x, y, side * z))),
      150,
    );
    addMesh(
      frame,
      sweep(
        path.slice(10, 65).filter((_, i) => i % 2 === 0),
        12.2,
        across,
      ),
      silver,
    );
    const tape = sweep(
      path.slice(48),
      (t, a) => {
        // Overlapping turns of tape, bulging between their edges
        const turn = (((t * 24 + (side * a) / (2 * Math.PI)) % 1) + 1) % 1;
        const r =
          13.9 + 0.75 * Math.sqrt(turn) + 0.35 * Math.sin(Math.PI * turn);
        return [r, r];
      },
      across,
    );
    addMesh(frame, tape, leather);
    const [last, end] = path.slice(-2);
    const plug = lathe(
      [
        [14.9, -1],
        [15, 1],
        [13.6, 3.2],
        [9, 4.4],
        [8, 3.8],
        [0, 3.8],
      ],
      36,
    );
    addMesh(
      frame,
      aligned(plug, end, end.clone().sub(last).normalize()),
      chrome,
    );
  }
}
