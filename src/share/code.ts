/*
 * Packs choices in a number, then in letters and digits. The number is an
 * asymmetric numeral system: a choice costs log2(total / weight) bits, whole
 * bits or not. The first choices cost nothing when only first choices follow
 * them, so a state which is the default one is 0, an empty text.
 */

/** Reads or writes: the same description of the format is used both ways */
export interface Coder {
  /** Index of the choice; the one given is only used to write */
  pick(index: number, weights: readonly number[]): number;
  /** One of count equal choices */
  digit(index: number, count: number): number;
  /** Only when writing: the value cannot be written as it is */
  miss(): void;
}

export class Writer implements Coder {
  /** Values which were rounded */
  misses = 0;
  private readonly steps: [start: number, weight: number, total: number][] = [];

  pick(index: number, weights: readonly number[]): number {
    const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
    const start = sum(weights.slice(0, index));
    this.steps.push([start, weights[index], sum(weights)]);
    return index;
  }

  digit(index: number, count: number): number {
    this.steps.push([index, 1, count]);
    return index;
  }

  miss(): void {
    this.misses++;
  }

  /** The last choice is written first, as it is read last */
  finish(): bigint {
    return this.steps.reduceRight((x, step) => {
      const [start, weight, total] = step.map(BigInt);
      return (x / weight) * total + start + (x % weight);
    }, 0n);
  }
}

export class Reader implements Coder {
  /** What is left to read: 0 at the end of a valid number */
  rest: bigint;

  constructor(value: bigint) {
    this.rest = value;
  }

  pick(_: number, weights: readonly number[]): number {
    const total = BigInt(weights.reduce((a, b) => a + b, 0));
    let offset = this.rest % total;
    let index = 0;
    while (offset >= weights[index]) offset -= BigInt(weights[index++]);
    this.rest = (this.rest / total) * BigInt(weights[index]) + offset;
    return index;
  }

  digit(_: number, count: number): number {
    const index = this.rest % BigInt(count);
    this.rest /= BigInt(count);
    return Number(index);
  }

  miss(): void {}
}

/**
 * Neither - nor _: some sites leave the punctuation at the end out of a link.
 * It would save one character out of a hundred.
 */
const ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const BASE = BigInt(ALPHABET.length);
/** Far above the longest state */
const MAX_LENGTH = 200;

/** Each text is a different number: "0" is not the same as "" or "00" */
export function toText(value: bigint): string {
  let text = "";
  for (let x = value; x > 0n; x /= BASE) {
    x--;
    text = ALPHABET[Number(x % BASE)] + text;
  }
  return text;
}

/** null when it is not a text of toText */
export function fromText(text: string): bigint | null {
  if (text.length > MAX_LENGTH) return null;
  let value = 0n;
  for (const letter of text) {
    const digit = ALPHABET.indexOf(letter);
    if (digit < 0) return null;
    value = value * BASE + BigInt(digit + 1);
  }
  return value;
}
