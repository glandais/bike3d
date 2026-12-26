import * as THREE from "three";

const standard = (color: string, roughness: number, metalness = 1) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** Shared by all the parts, never disposed */
export function createMaterials() {
  return {
    paint: new THREE.MeshPhysicalMaterial({
      metalness: 0.4,
      roughness: 0.4,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
    }),
    carbon: new THREE.MeshPhysicalMaterial({
      color: "#131416",
      metalness: 0.2,
      roughness: 0.5,
      clearcoat: 0.5,
      clearcoatRoughness: 0.3,
    }),
    bottle: new THREE.MeshPhysicalMaterial({
      color: "#d9cdb4",
      roughness: 0.35,
      clearcoat: 0.3,
    }),
    chrome: standard("#e6e8ea", 0.08),
    polished: standard("#d4d6d8", 0.2),
    brushed: standard("#b9bcc0", 0.38),
    alloy: standard("#a3a6aa", 0.32),
    steel: standard("#a3a5a8", 0.3),
    chainOuter: standard("#c9c4b8", 0.27),
    chainInner: standard("#8d8a84", 0.33),
    brass: standard("#c79a4b", 0.3),
    spoke: standard("#55585c", 0.35),
    black: standard("#17181a", 0.42, 0.7),
    rubber: standard("#17171a", 0.85, 0),
    skinwall: standard("#b98a55", 0.8, 0),
    leather: standard("#5b2f17", 0.5, 0),
    tape: standard("#1b1b1d", 0.8, 0),
    saddle: standard("#18181a", 0.6, 0),
  };
}

export type Materials = ReturnType<typeof createMaterials>;
