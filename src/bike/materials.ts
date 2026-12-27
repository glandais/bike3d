import * as THREE from "three";

const standard = (
  color: THREE.ColorRepresentation,
  roughness: number,
  metalness = 1,
) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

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
    anodized: new THREE.MeshPhysicalMaterial({
      color: "#141517",
      metalness: 0.6,
      roughness: 0.36,
      clearcoat: 0.8,
      clearcoatRoughness: 0.15,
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
    chainOuter: standard("#bebdba", 0.27),
    chainInner: standard("#858482", 0.33),
    brass: standard("#c79a4b", 0.3),
    /** Ground steel of the brake rotors */
    rotor: standard("#d9dadb", 0.36),
    /** Glass filled plastic of the housings */
    molded: standard("#1d1e20", 0.62, 0),
    /** Friction material of the brakes */
    pad: standard("#5a5148", 0.9, 0.2),
    spoke: standard("#55585c", 0.35),
    black: standard("#17181a", 0.42, 0.7),
    rubber: standard("#17171a", 0.85, 0),
    /** Bottom of small holes */
    pit: standard("#050506", 1, 0),
    /** Soft rubber of the brake hoods */
    hood: standard("#1c1c1f", 0.7, 0),
    skinwall: standard("#b98a55", 0.8, 0),
    screen: standard("#23282b", 0.12, 0),
    tanwall: standard("#8a6142", 0.75, 0),
    // Aluminium polished like a mirror, brighter than white in the dim studio
    silver: standard(new THREE.Color("#d4d6d8").multiplyScalar(1.15), 0.2),
    /** Thin lines painted around the lugs of the steel frame */
    lining: standard("#f3ead6", 0.45, 0),
    copper: standard("#c98055", 0.3),
    // Dark glossy anodized aluminium, bare carbon, then steel of the cogs
    crank: new THREE.MeshPhysicalMaterial({
      color: "#17181a",
      metalness: 0.7,
      roughness: 0.42,
      clearcoat: 0.5,
      clearcoatRoughness: 0.22,
    }),
    bareCarbon: new THREE.MeshPhysicalMaterial({
      color: "#232427",
      metalness: 0.3,
      roughness: 0.42,
      clearcoat: 0.4,
      clearcoatRoughness: 0.35,
    }),
    cog: standard("#c6c1b6", 0.34),
    nickel: standard("#a49d90", 0.34),
    leather: standard("#5b2f17", 0.5, 0),
    tape: standard("#1b1b1d", 0.8, 0),
    saddle: standard("#18181a", 0.6, 0),
  };
}

export type Materials = ReturnType<typeof createMaterials>;
