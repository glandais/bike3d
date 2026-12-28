/**
 * Constants of the model, in SI units. Standard dimensions come from ISO 606
 * (chain 081, 1/2 x 1/8 inch); the others are estimates, marked as such.
 */
export interface Params {
  /** Chain pitch, m */
  pitch: number;
  /** Chain, for each pin, kg (estimate) */
  pinMass: number;
  /** Stiffness of a link, N/m (estimate, within a factor of 2 or 3) */
  linkStiffness: number;
  /** Damping of a link, as a fraction of its tension by m/s, s/m (estimate) */
  linkDamping: number;
  /** Clearance of a new pin in its bushing, m (estimate) */
  jointPlay: number;
  /** Stiffness of a roller on a tooth, N/m (estimate) */
  toothStiffness: number;
  /** Damping of a roller on a tooth, s/m (estimate) */
  toothDamping: number;
  /** m */
  rollerRadius: number;
  /** Radius of a roller seat minus the one of a roller, m: middle of ISO 606 */
  seatPlay: number;
  /** Height of the teeth above the pitch circle, m */
  toothHeight: number;
  /** Friction of a pin in its bushing (estimate) */
  pinFriction: number;
  /** m */
  pinRadius: number;
  /** Friction moment of a joint without tension, N m (estimate) */
  jointMoment: number;
  /** Viscous friction of a joint, N m s (estimate) */
  jointViscosity: number;
  /** Below this speed the Coulomb friction of a joint fades, rad/s */
  jointSlip: number;
  /** Friction of a roller on a tooth: of its bushing, by the radii (estimate) */
  rollerFriction: number;
  /** Drag of the bearing of a pulley, by the force on it (estimate) */
  pulleyFriction: number;
  /** Below this speed the Coulomb friction of a roller fades, m/s */
  rollerSlip: number;
  /** Drag of the air, for each pin, N s/m (estimate) */
  airDrag: number;
  /** Cranks, chainring and moving part of the legs, kg m² (estimate) */
  crankInertia: number;
  /** Rear wheel, with the mass of the bike seen through it, kg m² */
  wheelInertia: number;
  /** m */
  wheelRadius: number;
  /** Bike and rider, kg */
  mass: number;
  rollingResistance: number;
  /** m² (estimate) */
  dragArea: number;
  /** kg/m³ */
  airDensity: number;
  /** m/s² */
  gravity: number;
  /** Strongest torque of the legs, N m (estimate) */
  legTorque: number;
  /** Fastest change of the cadence wanted by the rider, rad/s² (estimate) */
  cadenceSlew: number;
  /** How the rider holds the cadence, N m s and N m (tuned) */
  cadenceGain: number;
  cadenceIntegral: number;
  /** Substep, s */
  substep: number;
  /** Newton stops below this correction of the pins, m */
  tolerance: number;
  /** Same, when no roller landed or left and no joint changed of side, m */
  settledTolerance: number;
}

export const DEFAULT_PARAMS: Readonly<Params> = {
  pitch: 0.0127,
  pinMass: 3.7e-3,
  linkStiffness: 4e7,
  linkDamping: 0.2,
  jointPlay: 2e-5,
  toothStiffness: 5e7,
  toothDamping: 2,
  rollerRadius: 3.875e-3,
  seatPlay: 1.07e-4,
  toothHeight: 3.6e-3,
  pinFriction: 0.1,
  pinRadius: 1.8e-3,
  jointMoment: 2e-5,
  jointViscosity: 2e-6,
  jointSlip: 0.1,
  rollerFriction: 0.065,
  pulleyFriction: 0.01,
  rollerSlip: 5e-4,
  airDrag: 1e-4,
  crankInertia: 0.2,
  wheelInertia: 9.1,
  wheelRadius: 0.334,
  mass: 80,
  rollingResistance: 0.004,
  dragArea: 0.35,
  airDensity: 1.2,
  gravity: 9.81,
  legTorque: 150,
  cadenceSlew: 40,
  cadenceGain: 170,
  cadenceIntegral: 40,
  substep: 1 / 3000,
  tolerance: 1e-6,
  settledTolerance: 1e-5,
};
