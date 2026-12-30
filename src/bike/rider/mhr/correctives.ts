import type { Rig } from "./rig.ts";

/*
 * How the flesh follows the joints, beyond their turns: units which answer to
 * the angles, as in MHR, then a few shapes of the body, mixed by their answers
 */

/** What the units read of each joint, but for the first two */
const SEEN = 6;

export interface CorrectiveData {
  /** Where the inputs of each unit start; one more than the units */
  rows: Uint32Array;
  /** Number of an input */
  inputs: Uint16Array;
  weights: Float32Array;
  /** Shapes by units: how much each one takes of each answer */
  mix: Float32Array;
}

export class Correctives {
  private readonly data: CorrectiveData;
  private readonly seen: Float64Array;
  readonly answers: Float64Array;
  /** Of each shape */
  readonly amounts: Float64Array;

  constructor(data: CorrectiveData, joints: number) {
    this.data = data;
    this.seen = new Float64Array((joints - 2) * SEEN);
    this.answers = new Float64Array(data.rows.length - 1);
    this.amounts = new Float64Array(data.mix.length / this.answers.length);
  }

  /** After the parameters of the rig */
  update({ moves }: Rig): void {
    const { seen, answers, amounts } = this;
    const { rows, inputs, weights, mix } = this.data;
    for (let o = 0; o < seen.length; o += SEEN) {
      const a = (o / SEEN + 2) * 7;
      const [cx, sx] = [Math.cos(moves[a + 3]), Math.sin(moves[a + 3])];
      const [cy, sy] = [Math.cos(moves[a + 4]), Math.sin(moves[a + 4])];
      const [cz, sz] = [Math.cos(moves[a + 5]), Math.sin(moves[a + 5])];
      seen[o] = cy * cz - 1;
      seen[o + 1] = cy * sz;
      seen[o + 2] = -sy;
      seen[o + 3] = -cx * sz + sx * sy * cz;
      seen[o + 4] = cx * cz + sx * sy * sz - 1;
      seen[o + 5] = sx * cy;
    }
    amounts.fill(0);
    const units = answers.length;
    for (let u = 0; u < units; u++) {
      let v = 0;
      for (let k = rows[u]; k < rows[u + 1]; k++)
        v += weights[k] * seen[inputs[k]];
      answers[u] = v > 0 ? v : 0;
      if (v <= 0) continue;
      for (let s = 0; s < amounts.length; s++)
        amounts[s] += mix[s * units + u] * v;
    }
  }
}
