/** Rear derailleurs, which have different shapes and proportions */
export type RearModel =
  | "shimano"
  | "classic"
  | "sram"
  | "red"
  | "xplr"
  | "record-12"
  | "record-13"
  | "ekar";

/** What the simulation and the 3D parts need to know about a drivetrain */
export interface RoadParts {
  /** From the smallest; z is the distance from the middle of the bike, mm */
  chainrings: { teeth: number; z: number }[];
  /** From the smallest */
  cassette: { teeth: number; z: number }[];
  cogThickness: number;
  /** Guide, tension */
  pulleyTeeth: [number, number];
  /** Between the axles of the pulleys, mm */
  cageLength: number;
  /** Teeth of the biggest cog which the derailleur accepts */
  maxCog: number;
  /** Angle of the cone of the cassette with that cog, from the axle, rad */
  coneAngle: number;
  /** Between the teeth of the guide pulley and of the biggest cog, mm */
  cogGap: number;
  /** The same with the biggest cog it accepts: gives the size of the derailleur */
  maxCogGap: number;
  /** Links added to the chain around both biggest sprockets */
  extraLinks: number;
  /** Lateral speed of the derailleurs, mm/s */
  rearSpeed: number;
  frontSpeed: number;
  control: "cable" | "wire" | "wireless";
  chain: { width: number; flatTop: boolean };
  /** Look of the parts */
  style: "shimano" | "classic" | "sram" | "campagnolo";
  derailleur: RearModel;
  /** Of the crankset, 0: the chainrings are on the axle */
  arms: number;
}
