import { pitchRadius } from "./sim/chain.ts";
import type { RoadParts } from "./sim/road/parts.ts";

export interface Groupset {
  id: string;
  name: string;
  /** Teeth, from the smallest */
  chainrings: number[][];
  cassettes: Record<string, number[]>;
  /** Usual combination: index of the chainrings, name of the cassette */
  usual: { rings: number; cassette: string };
  /** Between the middles of two cogs, mm */
  pitch: number;
  thickness: number;
  chain: RoadParts["chain"];
  /** Lateral position of each chainring, mm */
  chainLine: number[];
  pulleyTeeth: [number, number];
  cageLength: number;
  cogGap: number;
  extraLinks: number;
  arms: number;
  /** Time to move by one cog, and by one chainring, s */
  shiftTime: { rear: number; front: number };
  control: RoadParts["control"];
  style: RoadParts["style"];
  derailleur: RoadParts["derailleur"];
  /** Its parts work with the ones of the other groupsets of the same family */
  family?: "di2" | "axs";
}

const ELECTRONIC = {
  shiftTime: { rear: 0.07, front: 0.19 },
  control: "wire" as const,
};
const WIRELESS = {
  shiftTime: { rear: 0.15, front: 0.25 },
  control: "wireless" as const,
};
const MECHANICAL = {
  shiftTime: { rear: 0.15, front: 0.3 },
  control: "cable" as const,
};
const SHORT_CAGE = 56;
const MEDIUM_CAGE = 86;
const LONG_CAGE = 98;

/**
 * Chain gap of the SRAM road derailleurs with 2 chainrings, mm, from their
 * manual, by teeth of the biggest cog
 */
const SRAM_GAPS: Record<number, number> = { 28: 12, 30: 10, 33: 5, 36: 5 };

/** From the smallest chainring: 5 mm between them */
const double = (chainLine: number) => [chainLine - 2.5, chainLine + 2.5];

const C11_30 = [11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 27, 30];
const C11_34 = [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34];
const C11_36 = [11, 12, 13, 14, 15, 17, 19, 21, 24, 28, 32, 36];

const SHIMANO_12 = {
  pitch: 3.55,
  thickness: 1.6,
  chain: { width: 5.3, flatTop: false },
  chainLine: double(44.5),
  pulleyTeeth: [11, 11] as [number, number],
  cageLength: MEDIUM_CAGE,
  cogGap: 6,
  extraLinks: 2,
  arms: 4,
  style: "shimano" as const,
  derailleur: "shimano" as const,
};

const SRAM_12 = {
  cassettes: {
    "10-28": [10, 11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 28],
    "10-30": [10, 11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30],
    "10-33": [10, 11, 12, 13, 14, 15, 17, 19, 21, 24, 28, 33],
    "10-36": [10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 36],
  },
  // Not published: the one of the mountain bike groupsets
  pitch: 3.65,
  thickness: 1.6,
  chain: { width: 5.05, flatTop: true },
  chainLine: double(45),
  cageLength: MEDIUM_CAGE,
  cogGap: 10,
  extraLinks: 2,
  arms: 0,
  style: "sram" as const,
  derailleur: "sram" as const,
  ...WIRELESS,
};

/**
 * Drivetrains of the market, from the pages and the manuals of the makers and
 * from shops. Not published, so assumed: the length of the cages, the pitch of
 * the SRAM cassettes and the teeth of most of their pulleys, the time of the
 * wireless and mechanical shifts.
 */
export const GROUPSETS: readonly Groupset[] = [
  {
    ...SHIMANO_12,
    id: "shimano-105",
    family: "di2",
    name: "Shimano 105 Di2, 2×12",
    chainrings: [
      [34, 50],
      [36, 52],
    ],
    cassettes: { "11-34": C11_34, "11-36": C11_36 },
    usual: { rings: 0, cassette: "11-34" },
    ...ELECTRONIC,
  },
  {
    ...SHIMANO_12,
    id: "shimano-ultegra",
    family: "di2",
    name: "Shimano Ultegra Di2, 2×12",
    chainrings: [
      [34, 50],
      [36, 52],
      [40, 54],
    ],
    cassettes: { "11-30": C11_30, "11-34": C11_34 },
    usual: { rings: 1, cassette: "11-30" },
    ...ELECTRONIC,
  },
  {
    ...SHIMANO_12,
    id: "shimano-dura-ace",
    family: "di2",
    name: "Shimano Dura-Ace Di2, 2×12",
    chainrings: [
      [34, 50],
      [36, 52],
      [40, 54],
    ],
    cassettes: {
      "11-28": [11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 24, 28],
      "11-30": C11_30,
      "11-34": C11_34,
    },
    usual: { rings: 2, cassette: "11-30" },
    ...ELECTRONIC,
  },
  {
    ...SHIMANO_12,
    id: "shimano-tiagra",
    name: "Shimano Tiagra, 2×10",
    chainrings: [
      [34, 50],
      [36, 52],
    ],
    cassettes: {
      "12-28": [12, 13, 14, 15, 17, 19, 21, 23, 25, 28],
      "11-32": [11, 12, 14, 16, 18, 20, 22, 25, 28, 32],
      "11-34": [11, 13, 15, 17, 19, 21, 23, 26, 30, 34],
    },
    usual: { rings: 0, cassette: "11-32" },
    pitch: 3.95,
    chain: { width: 5.88, flatTop: false },
    chainLine: double(43.5),
    ...MECHANICAL,
  },
  {
    ...SHIMANO_12,
    id: "shimano-claris",
    name: "Shimano Claris, 2×8",
    chainrings: [[34, 50]],
    cassettes: {
      "12-25": [12, 13, 15, 17, 19, 21, 23, 25],
      "11-28": [11, 13, 15, 17, 19, 21, 24, 28],
      "11-32": [11, 13, 15, 18, 21, 24, 28, 32],
      "11-34": [11, 13, 15, 18, 21, 24, 28, 34],
    },
    usual: { rings: 0, cassette: "11-32" },
    pitch: 4.8,
    thickness: 1.8,
    chain: { width: 7.3, flatTop: false },
    chainLine: double(43.5),
    ...MECHANICAL,
  },
  {
    ...SHIMANO_12,
    id: "shimano-7800",
    name: "Shimano Dura-Ace 7800, 2×10 (2003)",
    chainrings: [[39, 53]],
    cassettes: {
      "11-23": [11, 12, 13, 14, 15, 16, 17, 19, 21, 23],
      "12-25": [12, 13, 14, 15, 16, 17, 19, 21, 23, 25],
    },
    usual: { rings: 0, cassette: "12-25" },
    pitch: 3.95,
    chain: { width: 5.88, flatTop: false },
    chainLine: double(43.5),
    cageLength: SHORT_CAGE,
    cogGap: 9,
    arms: 5,
    style: "classic",
    derailleur: "classic",
    ...MECHANICAL,
  },
  {
    ...SHIMANO_12,
    id: "shimano-grx-2",
    name: "Shimano GRX, 2×12 (gravel)",
    chainrings: [[31, 48]],
    cassettes: { "11-34": C11_34, "11-36": C11_36 },
    usual: { rings: 0, cassette: "11-36" },
    chainLine: double(47),
    pulleyTeeth: [11, 13],
    cageLength: 90,
    extraLinks: 3,
    ...MECHANICAL,
  },
  {
    ...SHIMANO_12,
    id: "shimano-grx-1",
    name: "Shimano GRX, 1×12 (gravel)",
    chainrings: [[40], [42]],
    cassettes: {
      "10-45": [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 40, 45],
      "10-51": [10, 12, 14, 16, 18, 21, 24, 28, 33, 39, 45, 51],
    },
    usual: { rings: 0, cassette: "10-45" },
    chainLine: [49.7],
    pulleyTeeth: [13, 13],
    cageLength: LONG_CAGE,
    extraLinks: 4,
    ...MECHANICAL,
  },
  {
    ...SRAM_12,
    id: "sram-rival",
    family: "axs",
    name: "SRAM Rival AXS, 2×12",
    chainrings: [
      [33, 46],
      [35, 48],
    ],
    usual: { rings: 1, cassette: "10-36" },
    pulleyTeeth: [12, 12],
  },
  {
    ...SRAM_12,
    id: "sram-force",
    family: "axs",
    name: "SRAM Force AXS, 2×12",
    chainrings: [
      [33, 46],
      [35, 48],
      [37, 50],
    ],
    usual: { rings: 1, cassette: "10-33" },
    pulleyTeeth: [12, 12],
  },
  {
    ...SRAM_12,
    id: "sram-red",
    family: "axs",
    derailleur: "red",
    name: "SRAM Red AXS, 2×12",
    chainrings: [
      [33, 46],
      [35, 48],
      [37, 50],
      [39, 52],
      [41, 54],
      [43, 56],
    ],
    usual: { rings: 1, cassette: "10-28" },
    pulleyTeeth: [12, 14],
  },
  {
    ...SRAM_12,
    id: "sram-xplr",
    derailleur: "xplr",
    name: "SRAM XPLR AXS, 1×13 (gravel)",
    chainrings: [[38], [40], [42], [44], [46], [48], [50]],
    cassettes: {
      "10-46": [10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 38, 46],
    },
    usual: { rings: 1, cassette: "10-46" },
    chainLine: [47.5],
    pulleyTeeth: [14, 16],
    // Measured on a photo, as its pulleys
    cageLength: 84,
    extraLinks: 2,
  },
  {
    ...SHIMANO_12,
    id: "campagnolo-12",
    derailleur: "record-12",
    name: "Campagnolo Super Record Wireless, 2×12",
    style: "campagnolo",
    chainrings: [
      [29, 45],
      [32, 48],
      [34, 50],
    ],
    cassettes: {
      "10-25": [10, 11, 12, 13, 14, 15, 16, 17, 19, 21, 23, 25],
      "10-27": [10, 11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 27],
      "10-29": [10, 11, 12, 13, 14, 15, 17, 19, 21, 23, 26, 29],
    },
    usual: { rings: 1, cassette: "10-29" },
    pitch: 3.5,
    thickness: 1.45,
    chain: { width: 5.15, flatTop: false },
    chainLine: double(45.8),
    pulleyTeeth: [12, 12],
    ...WIRELESS,
  },
  {
    ...SHIMANO_12,
    id: "campagnolo-13",
    derailleur: "record-13",
    name: "Campagnolo Super Record 13, 2×13",
    style: "campagnolo",
    chainrings: [
      [29, 45],
      [32, 48],
      [34, 50],
      [36, 52],
      [39, 53],
      [39, 54],
      [39, 55],
    ],
    cassettes: {
      "10-29": [10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 23, 26, 29],
      "10-33": [10, 11, 12, 13, 14, 15, 16, 18, 20, 23, 26, 29, 33],
      "11-32": [11, 12, 13, 14, 15, 16, 17, 18, 20, 23, 26, 29, 32],
      "11-36": [11, 12, 13, 14, 15, 16, 18, 20, 23, 26, 29, 32, 36],
    },
    usual: { rings: 1, cassette: "10-33" },
    pitch: 3.35,
    thickness: 1.45,
    chain: { width: 4.9, flatTop: false },
    chainLine: double(45.8),
    pulleyTeeth: [14, 14],
    ...WIRELESS,
  },
  {
    ...SHIMANO_12,
    id: "campagnolo-ekar",
    derailleur: "ekar",
    name: "Campagnolo Ekar, 1×13 (gravel)",
    style: "campagnolo",
    chainrings: [[38], [40], [42], [44]],
    cassettes: {
      "9-36": [9, 10, 11, 12, 13, 14, 16, 18, 20, 23, 27, 31, 36],
      "9-42": [9, 10, 11, 12, 13, 14, 16, 18, 21, 25, 30, 36, 42],
      "10-44": [10, 11, 12, 13, 14, 15, 17, 19, 22, 26, 32, 38, 44],
    },
    usual: { rings: 1, cassette: "9-42" },
    pitch: 3.35,
    thickness: 1.45,
    chain: { width: 4.9, flatTop: false },
    chainLine: [47.5],
    pulleyTeeth: [12, 12],
    cageLength: LONG_CAGE,
    extraLinks: 4,
    ...MECHANICAL,
  },
];

/** Middle of the smallest cog, for a 142 mm hub */
const FIRST_COG = 63.2;

export interface RoadDrivetrain {
  /** Levers, brakes, front derailleur and chain; the other parts at first */
  groupset: string;
  /** Groupsets of the crankset and of the rear derailleur, when they differ */
  crankset?: string;
  derailleur?: string;
  /** Index in the chainrings of the crankset */
  rings: number;
  cassette: string;
}

export const findGroupset = (id: string): Groupset =>
  GROUPSETS.find((g) => g.id === id) ?? GROUPSETS[0];

/** The groupsets whose parts can be mixed with the ones of this one, itself first */
export function familyOf(id: string): Groupset[] {
  const own = findGroupset(id);
  const others = GROUPSETS.filter(
    (g) => g !== own && g.family && g.family === own.family,
  );
  return [own, ...others];
}

const biggest = (teeth: number[]) => teeth[teeth.length - 1];

/** Teeth of the biggest cog which its rear derailleur accepts */
export const maxCogOf = ({ cassettes }: Groupset): number =>
  Math.max(...Object.values(cassettes).map(biggest));

/** Every cassette with the right number of cogs, the smallest ones first */
export function cassettesOf(id: string): [name: string, teeth: number[]][] {
  const all = familyOf(id).flatMap((g) => Object.entries(g.cassettes));
  return [...new Map(all)].sort(([, a], [, b]) => biggest(a) - biggest(b));
}

/** Its rear derailleur has to accept the cassette */
export const fitsDerailleur = (
  {
    groupset,
    derailleur = groupset,
  }: Pick<RoadDrivetrain, "groupset" | "derailleur">,
  teeth: number[],
): boolean => biggest(teeth) <= maxCogOf(findGroupset(derailleur));

export function roadParts(drivetrain: RoadDrivetrain): RoadParts {
  const { groupset, crankset = groupset, derailleur = groupset } = drivetrain;
  const own = findGroupset(groupset);
  const crank = findGroupset(crankset);
  const g = findGroupset(derailleur);
  const rings =
    crank.chainrings[drivetrain.rings] ?? crank.chainrings[crank.usual.rings];
  const cogs =
    new Map(cassettesOf(groupset)).get(drivetrain.cassette) ??
    own.cassettes[own.usual.cassette];
  const widest = Object.values(g.cassettes).reduce((a, b) =>
    biggest(b) > biggest(a) ? b : a,
  );
  const maxCog = biggest(widest);
  const gapFor = (cog: number) => {
    if (g.style === "sram") return SRAM_GAPS[cog] ?? g.cogGap;
    // Shimano wants a larger gap for the smaller cassettes
    if (g.style === "shimano")
      return g.cogGap + Math.min(8, 2 * (maxCog - cog));
    return g.cogGap;
  };
  return {
    chainrings: rings.map((teeth, i) => ({ teeth, z: crank.chainLine[i] })),
    cassette: cogs.map((teeth, i) => ({
      teeth,
      z: FIRST_COG - own.pitch * i,
    })),
    cogThickness: own.thickness,
    pulleyTeeth: g.pulleyTeeth,
    cageLength: g.cageLength,
    maxCog,
    coneAngle: Math.atan2(
      pitchRadius(maxCog) - pitchRadius(widest[0]),
      g.pitch * (widest.length - 1),
    ),
    cogGap: gapFor(biggest(cogs)),
    maxCogGap: gapFor(maxCog),
    extraLinks: g.extraLinks,
    rearSpeed: g.pitch / g.shiftTime.rear,
    frontSpeed: 5 / own.shiftTime.front,
    control: own.control,
    chain: own.chain,
    arms: crank.arms,
    style: own.style,
    derailleur: g.derailleur,
  };
}
