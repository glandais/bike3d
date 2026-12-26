/** Where the moving parts are. Bike axes: mm, from the rear axle, x forward */
export interface DrivetrainPose {
  /** x, y, z of the pins of the chain */
  pins: Float64Array;
  /** Load of each link, -1: squeezed, 1: overstretched */
  load: Float64Array;
  /** Rotations around z; a roller seat is at this angle on the toothed parts */
  crank: number;
  sprocket: number;
  wheel: number;
  /** Guide and tension pulleys of the derailleur */
  pulleys: [number, number];
  /** rad/s, positive when going forward */
  wheelSpeed: number;
}
