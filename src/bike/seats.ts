import * as THREE from "three";
import { along, type BikeGeometry, type Point } from "../geometry.ts";
import type { Origin, Parts } from "../parts.ts";
import { SADDLES } from "../saddle.ts";
import {
  POST as BIG_BLOCK_POST,
  SADDLE as BIG_BLOCK,
} from "./allcity/parts.ts";
import {
  POST as TEAMMACHINE_POST,
  SADDLE as TEAMMACHINE,
} from "./bmc/parts.ts";
import { createAeroPost } from "./carbon/seatpost.ts";
import {
  POST as TIPO_PISTA_POST,
  SADDLE as TIPO_PISTA,
} from "./cinelli/parts.ts";
import { POST as LANGSTER_POST, SADDLE as LANGSTER } from "./langster/parts.ts";
import { createLookSaddle, createLookSeatpost } from "./look/seat.ts";
import type { Materials } from "./materials.ts";
import { POST as SCULTURA_POST, SADDLE as SCULTURA } from "./merida/parts.ts";
import {
  type PostShape,
  type SaddleShape,
  createMetalSaddle,
  createPost,
} from "./metal/seat.ts";
import { POST as PACER_POST, SADDLE as PACER } from "./pacer/parts.ts";
import {
  RAIL_CLAMP,
  createSaddle,
  createSeatpost,
  createSaddleClamp,
} from "./road/cockpit.ts";
import { POWER } from "./road/saddles.ts";
import { at, v3 } from "./shapes.ts";
import {
  POST as STEAMROLLER_POST,
  SADDLE as STEAMROLLER,
} from "./surly/parts.ts";
import { POST as TARMAC_POST } from "./tarmac/parts.ts";
import { addSeatpost, createLeatherSaddle } from "./track/seat.ts";
import { mergeMeshes } from "./tubes.ts";
import { POST as VENGE_POST } from "./venge/parts.ts";

/* Seatposts and saddles, which go from a bike to another one */

/** rails: height of the ones of the saddle, along the seat tube */
type CreatePost = (
  m: Materials,
  rails: number,
  g: BikeGeometry,
) => THREE.Object3D;

const round =
  (shape: PostShape): CreatePost =>
  (m, rails, g) =>
    createPost(m, rails, g, shape);

const POSTS: Record<Origin, CreatePost> = {
  track: (m, rails, g) => {
    const post = new THREE.Group();
    addSeatpost(post, at(g.j), at(along(g.bb, g.seatAxis, rails)), m);
    return mergeMeshes(post);
  },
  road: (m, rails, g) => {
    const clamp = createSaddleClamp(m);
    const { x, y } = railsPlace(rails, g, "road");
    clamp.position.set(x, y + RAIL_CLAMP, 0);
    return new THREE.Group().add(createSeatpost(m, rails, g), clamp);
  },
  "look-875": createLookSeatpost,
  langster: round(LANGSTER_POST),
  "tipo-pista": round(TIPO_PISTA_POST),
  "big-block": round(BIG_BLOCK_POST),
  steamroller: round(STEAMROLLER_POST),
  "tarmac-sl8": (m, rails, g) => createAeroPost(m, rails, g, TARMAC_POST),
  venge: (m, rails, g) => createAeroPost(m, rails, g, VENGE_POST),
  scultura: round(SCULTURA_POST),
  teammachine: (m, rails, g) => createAeroPost(m, rails, g, TEAMMACHINE_POST),
  pacer: round(PACER_POST),
};

/** Around the middle of its rails on the clamp */
type CreateSaddle = (m: Materials) => THREE.Object3D;

const metal =
  (shape: SaddleShape): CreateSaddle =>
  (m) =>
    createMetalSaddle(m, shape);

/** The origin of these ones is on their top */
const lifted = (saddle: THREE.Object3D): THREE.Group => {
  saddle.position.y += RAIL_CLAMP;
  return new THREE.Group().add(saddle);
};

const CREATE_SADDLE: Record<Origin, CreateSaddle> = {
  track: (m) => {
    const head = v3(0, -(SADDLES.track.raise ?? 0));
    return mergeMeshes(new THREE.Group().add(createLeatherSaddle(head, m)));
  },
  // The clamp is with the seatpost
  road: (m) => lifted(createSaddle(m, false)),
  "look-875": (m) => lifted(createLookSaddle(m)),
  langster: metal(LANGSTER),
  "tipo-pista": metal(TIPO_PISTA),
  "big-block": metal(BIG_BLOCK),
  steamroller: metal(STEAMROLLER),
  "tarmac-sl8": metal(POWER),
  venge: metal(POWER),
  scultura: metal(SCULTURA),
  teammachine: metal(TEAMMACHINE),
  pacer: metal(PACER),
};

export const createPostPart = (
  m: Materials,
  rails: number,
  g: BikeGeometry,
  name: Parts["seatpost"],
): THREE.Object3D => POSTS[name](m, rails, g);

export const createSaddlePart = (
  m: Materials,
  name: Parts["saddle"],
): THREE.Object3D => CREATE_SADDLE[name](m);

/** Middle of the rails, on the clamp of a seatpost */
export function railsPlace(
  rails: number,
  g: BikeGeometry,
  post: Parts["seatpost"],
): Point {
  const { setback, raise = 0 } = SADDLES[post];
  const { x, y } = along(g.bb, g.seatAxis, rails);
  return { x: x - setback, y: y + raise };
}
