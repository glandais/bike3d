import { DEFAULT_PARAMS, type Params } from "../dynamics/params.ts";

/**
 * Constants of a road bike which differ from those of the track bike. The chain
 * is narrower: 250 g for 114 links. The others are those of ride.ts.
 */
export const ROAD_PARAMS: Readonly<Params> = {
  ...DEFAULT_PARAMS,
  pinMass: 2.2e-3,
  mass: 83,
  dragArea: 0.32,
  airDensity: 1.225,
};

/** Cassette, free hub body and seat of the chain on it, kg m² (estimate) */
export const CASSETTE_INERTIA = 4e-4;
/** Cage and pulleys around the axle of the cage, kg m² (estimate) */
export const CAGE_INERTIA = 2e-4;
/** Both rims and tires, seen from the rear wheel, kg m² (estimate) */
export const WHEELS_INERTIA = 0.2;
