import * as THREE from "three";
import { knit, shoeSkin, skin, turnedMetal, uneven } from "./finishes.ts";

const standard = (
  color: THREE.ColorRepresentation,
  roughness: number,
  metalness = 1,
) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** Carbon molded from chips of fibers, which shine in different directions */
function forgedCarbon(): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({
    color: "#2b2d30",
    metalness: 0.45,
    roughness: 0.4,
    clearcoat: 0.5,
    clearcoatRoughness: 0.3,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vChip;\nvarying vec3 vChipSide;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvChip = position;\nvChipSide = abs(normal);",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vChip;
varying vec3 vChipSide;
float chipHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float chipNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = smoothstep(0.0, 1.0, p - i);
  vec2 e = vec2(0.0, 1.0);
  return mix(
    mix(mix(chipHash(i), chipHash(i + e.yxx), f.x),
        mix(chipHash(i + e.xyx), chipHash(i + e.yyx), f.x), f.y),
    mix(mix(chipHash(i + e.xxy), chipHash(i + e.yxy), f.x),
        mix(chipHash(i + e.xyy), chipHash(i + e.yyy), f.x), f.y),
    f.z);
}
/** Long fibers in one direction, x: along it */
float chipLayer(vec3 p, float a) {
  p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy;
  return 0.65 * chipNoise(p * vec3(0.12, 0.55, 0.3))
    + 0.35 * chipNoise(p * vec3(0.3, 2.6, 0.9) + 17.0);
}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
// The chips lie flat on each face
vec3 chip = vChip + 100.0;
if (vChipSide.y > max(vChipSide.x, vChipSide.z)) chip = chip.xzy;
else if (vChipSide.x > vChipSide.z) chip = chip.zyx;
float chipSide = smoothstep(0.4, 0.6, chipNoise(chip * 0.13));
float chipShine = mix(chipLayer(chip, 0.5), chipLayer(chip, -0.9), chipSide);
chipShine = smoothstep(0.3, 0.75, chipShine);
diffuseColor.rgb *= mix(0.55, 2.6, chipShine * chipShine);`,
      );
  };
  return material;
}

/**
 * The brake levers and the shifters of a flat bar all have it: satin black,
 * with a fine grain
 */
const control = () =>
  uneven(
    new THREE.MeshPhysicalMaterial({
      color: "#1c1d1f",
      roughness: 0.5,
      metalness: 0.3,
    }),
    0.3,
    28,
  );

/** Shared by all the parts, never disposed */
export function createMaterials() {
  return {
    paint: new THREE.MeshPhysicalMaterial({
      // See the finish of the models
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
    /** Dark plating of the cages of the front derailleurs */
    darkChrome: standard("#aaa49e", 0.13),
    brushed: standard("#b9bcc0", 0.38),
    alloy: standard("#a3a6aa", 0.32),
    steel: standard("#a3a5a8", 0.3),
    chainOuter: standard("#bebdba", 0.27),
    chainInner: standard("#858482", 0.33),
    brass: standard("#c79a4b", 0.3),
    /** Ground steel of the brake rotors */
    rotor: turnedMetal("#b4b6b8", 0.3, 0.7),
    /** Glass filled plastic of the housings */
    molded: uneven(standard("#1f2022", 0.58, 0), 0.35, 14),
    /** Shifters of the flat bars: with a cable, wireless, and with a wire */
    shifter: control(),
    pod: control(),
    switchShell: control(),
    /** Brake levers beside them, with their caps and their blades */
    brakeBody: control(),
    brakeCap: control(),
    brakeBlade: control(),
    /** Friction material of the brakes */
    pad: standard("#5a5148", 0.9, 0.2),
    spoke: standard("#55585c", 0.35),
    black: standard("#17181a", 0.42, 0.7),
    rubber: uneven(standard("#1b1b1d", 0.88, 0), 0.25, 22),
    /** Smooth plastic of the housings and of the hoses */
    housing: standard("#131315", 0.45, 0),
    /** Bottom of small holes */
    pit: standard("#050506", 1, 0),
    /** Soft rubber of the brake hoods */
    hood: uneven(standard("#1d1d1f", 0.74, 0), 0.35, 16),
    skinwall: standard("#b98a55", 0.8, 0),
    screen: standard("#23282b", 0.12, 0),
    /** Black glass around the screen, and the white case of the computer */
    glass: standard("#08090a", 0.1, 0),
    computer: standard("#e4e5e4", 0.42, 0),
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
    // Brake levers of the track bikes: pearl paint, and its shinier blade
    leverBody: new THREE.MeshPhysicalMaterial({
      color: "#1d2121",
      metalness: 0.6,
      roughness: 0.46,
      clearcoat: 0.35,
      clearcoatRoughness: 0.35,
    }),
    leverBlade: new THREE.MeshPhysicalMaterial({
      color: "#444c50",
      metalness: 0.85,
      roughness: 0.3,
      clearcoat: 0.5,
      clearcoatRoughness: 0.15,
    }),
    bareCarbon: new THREE.MeshPhysicalMaterial({
      color: "#232427",
      metalness: 0.3,
      roughness: 0.42,
      clearcoat: 0.4,
      clearcoatRoughness: 0.35,
    }),
    forgedCarbon: forgedCarbon(),
    cog: turnedMetal("#c6c1b6", 0.3),
    cogNickel: turnedMetal("#a49d90", 0.3),
    cogSteel: turnedMetal("#a3a5a8", 0.28),
    /** Machined faces of the big cog and of the chainring of SRAM */
    ring: turnedMetal("#b9bcc0", 0.32),
    nickel: standard("#a49d90", 0.34),
    /** Satin steel plates of the clipless pedals */
    pedalPlate: standard("#737578", 0.5),
    /** Bronze plating of the steel of the SPD pedals */
    bronzed: standard("#8f807b", 0.4),
    leather: standard("#5b2f17", 0.5, 0),
    tape: uneven(standard("#1a1a1c", 0.8, 0), 0.3, 18),
    whiteTape: standard("#dcdcd9", 0.75, 0),
    /** Shinier tape, as smooth leather */
    corkTape: standard("#17181a", 0.46, 0.1),
    /** Rider on the bike; the bands of its clothes have the paint */
    riderSkin: skin(),
    riderJersey: knit("#a9a8a4", 0.72, 0.25),
    /** As the jersey, for what does not bend with the body */
    riderSock: standard("#a9a8a4", 0.8, 0),
    riderShorts: knit("#101113", 0.62, 0.06),
    /** Shoes: microfibre with its holes, for the road and for gravel, then the
        rough coat of the second one, their heel cups, dials and gold letters */
    roadShoe: shoeSkin("road"),
    gravelShoe: shoeSkin("gravel"),
    shoeCoat: shoeSkin("coat"),
    shoePanel: shoeSkin("plain"),
    heelCup: new THREE.MeshPhysicalMaterial({
      color: "#141517",
      roughness: 0.34,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
    }),
    dial: standard("#111214", 0.55, 0),
    cleat: standard("#d8b21c", 0.55, 0),
    riderHelmet: standard("#bcbbb7", 0.4, 0),
    /** Foam under the shell of the helmet, and its woven straps */
    foam: standard("#141516", 0.9, 0),
    riderStrap: standard("#1b1c1e", 0.85, 0),
    /** Dark lens of its glasses, with a coating which reflects some colors */
    riderLens: new THREE.MeshPhysicalMaterial({
      color: "#0b0c10",
      roughness: 0.06,
      iridescence: 0.7,
      iridescenceIOR: 1.8,
      iridescenceThicknessMaximum: 260,
    }),
    jerseyBand: knit("#888888", 0.72, 0.1),
    saddle: uneven(standard("#18181a", 0.56, 0), 0.4, 30),
  };
}

export type Materials = ReturnType<typeof createMaterials>;
