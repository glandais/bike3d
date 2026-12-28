import type * as THREE from "three";
import type { RearModel, RoadParts } from "../../sim/road/parts.ts";
import type { Materials } from "../materials.ts";
import type { Part } from "../shapes.ts";
import type { LinkSize, Linkage } from "./forging.ts";
import type { CageLook, CageShape } from "./rear-cage.ts";
import { EKAR, RECORD_12, RECORD_13 } from "./rear-campagnolo.ts";
import { CABLE, MOTOR } from "./rear-shadow.ts";
import { DURA } from "./rear-shimano.ts";
import { RED, SRAM, XPLR } from "./rear-sram.ts";

/** Shapes of a rear derailleur; its links come from their traced outlines */
export interface RearLook {
  /** f: size of this derailleur, compared to the traced one */
  links(f: number): LinkSize[];
  /** Around the bolt */
  body(m: Materials, k: Linkage): Part;
  /** 0: outer link; x: along it, z: outwards; from its fixed pivot */
  link(m: Materials, i: number, length: number): Part;
  /** Around the axle of the cage; z = 0: pulleys, z0: above the cage */
  knuckle(m: Materials, k: Linkage, z0: number): Part;
  shape: CageShape;
  cage(m: Materials): CageLook;
  /** From the body to the outer link */
  cable?: {
    /** Where the bare cable starts, on the axis of the barrel adjuster */
    from: THREE.Vector3;
    /** End of the housing in it */
    back: THREE.Vector3;
    to: THREE.Vector3;
  };
  /** Connector of the electric wire, and the direction of the wire */
  plug?: { end: THREE.Vector3; out: THREE.Vector3 };
}

const LOOKS: Record<Exclude<RearModel, "shimano">, RearLook> = {
  classic: DURA,
  sram: SRAM,
  red: RED,
  xplr: XPLR,
  "record-12": RECORD_12,
  "record-13": RECORD_13,
  ekar: EKAR,
};

export const rearLook = ({ derailleur, control }: RoadParts): RearLook =>
  derailleur !== "shimano"
    ? LOOKS[derailleur]
    : control === "cable"
      ? CABLE
      : MOTOR;
