/** How one of the images of a long exposure differs from the plain one */
export interface Sample {
  /** Shift of the image, in pixels */
  pixel: Shift;
  /** Place in the lens and on the lamp, in a disc of radius 1 */
  lens: Shift;
  lamp: Shift;
  /** Of the noise of the shadows, from 0 to 1 */
  turn: number;
}

export type Shift = [x: number, y: number];

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Images of a long exposure; prime with the steps below */
export const SAMPLES = 48;
/** Orders of the points in both discs, for them not to move together */
const LENS_STEP = 11;
const LAMP_STEP = 29;

/** Evenly spread over a disc */
function inDisc(i: number): Shift {
  const r = Math.sqrt((i + 0.5) / SAMPLES);
  return [r * Math.cos(i * GOLDEN_ANGLE), r * Math.sin(i * GOLDEN_ANGLE)];
}

export const sampleAt = (i: number): Sample => ({
  // Evenly spread over a square, whatever their number is
  pixel: [(i + 0.5) / SAMPLES - 0.5, ((0.5 + i * 0.7548777) % 1) - 0.5],
  lens: inDisc((i * LENS_STEP) % SAMPLES),
  lamp: inDisc((i * LAMP_STEP) % SAMPLES),
  turn: (i * 0.618034) % 1,
});
