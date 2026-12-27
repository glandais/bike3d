/** Limits of a slide, m/s² and m/s: it adds about 100 N to the tension of a ride */
const ACCELERATION = 5;
const SPEED = 0.01;

/**
 * A length which the user changes at once, and which goes there with a limited
 * acceleration: a jump would hit the chain like a hammer.
 */
export class Slide {
  /** m */
  value: number;
  /** m/s */
  speed = 0;
  target: number;

  constructor(value: number) {
    this.value = this.target = value;
  }

  /** Goes there at once */
  jump(target: number): void {
    this.value = this.target = target;
    this.speed = 0;
  }

  get arrived(): boolean {
    return this.value === this.target && this.speed === 0;
  }

  move(h: number): void {
    const left = this.target - this.value;
    const most = ACCELERATION * h;
    if (Math.abs(left) <= most * h && Math.abs(this.speed) <= 2 * most) {
      this.jump(this.target);
      return;
    }
    // The speed from which it can still stop in time
    const braking = Math.sqrt(1.6 * ACCELERATION * Math.abs(left));
    const wanted = Math.sign(left) * Math.min(SPEED, braking);
    this.speed += Math.max(-most, Math.min(most, wanted - this.speed));
    this.value += this.speed * h;
  }
}
