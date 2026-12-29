import { COG, RING, type Drivetrain } from "./drivetrain.ts";
import type { Params } from "./params.ts";
import { slopeTorque } from "../effort.ts";
import { aeroDrag, rollingDrag, type Rider } from "./rider.ts";

/**
 * Chain too short for the wheels: such a bike does not exist. The wheels turn
 * together, and the chain is only a picture, a stretched belt.
 */
export class OverstretchedChain {
  private readonly d: Drivetrain;
  /** Pin on the seat 0 of the chainring */
  private readonly first: number;
  /** Teeth between the picture and the angle of the sprocket */
  private readonly teeth: number;

  constructor(d: Drivetrain, first: number) {
    this.d = d;
    this.first = first;
    const { step } = d.wheels[COG];
    // The rear wheel carries the bike: its speed is kept
    d.w[RING] = (d.w[COG] * d.wheels[COG].teeth) / d.wheels[RING].teeth;
    this.teeth = Math.round((d.a[COG] - this.cogAngle(d.a[RING])) / step);
  }

  substep(rider: Rider, p: Params, rpm: number, h: number): void {
    const { a, w, wheels } = this.d;
    const ratio = wheels[RING].teeth / wheels[COG].teeth;
    rider.h = h;
    rider.follow(rpm, w);
    const inertia = p.crankInertia + p.wheelInertia * ratio * ratio;
    const road = aeroDrag(p, w[RING] * ratio) + slopeTorque(p, rider.grade);
    const torque = rider.push(w[RING]) + road * ratio;
    const stopping = -(inertia * w[RING]) / h - torque;
    const drag = rollingDrag(p, stopping / ratio, rider.brakes) * ratio;
    w[RING] += (h * (torque + drag)) / inertia;
    rider.learn(w);
    a[RING] += h * w[RING];
    w[COG] = w[RING] * ratio;
  }

  /** Puts the pins and the sprocket for an angle of the crank */
  draw(crank: number): void {
    const { n, q, a, chainstay, wheels } = this.d;
    const [ring, cog] = wheels;
    const { top, phase, onRing, onCog, run } = this.belt(crank);
    a[COG] = this.cogAngle(crank) + this.teeth * cog.step;
    const cos = Math.cos(top);
    const sin = Math.sin(top);
    const ringX = chainstay + ring.radius * cos;
    const cogX = cog.radius * cos;
    for (let i = 0; i < n; i++) {
      // Links from the top of the chainring
      let u = (i + phase) % n;
      if (u < 0) u += n;
      let x: number;
      let y: number;
      if (u < run) {
        const t = u / run;
        x = ringX + (cogX - ringX) * t;
        y = sin * (ring.radius + (cog.radius - ring.radius) * t);
      } else if (u < run + onCog) {
        const angle = top + (u - run) * cog.step;
        x = cog.radius * Math.cos(angle);
        y = cog.radius * Math.sin(angle);
      } else if (u < n - onRing) {
        const t = (u - run - onCog) / run;
        x = cogX + (ringX - cogX) * t;
        y = -sin * (cog.radius + (ring.radius - cog.radius) * t);
      } else {
        const angle = top + (u - n) * ring.step;
        x = chainstay + ring.radius * Math.cos(angle);
        y = ring.radius * Math.sin(angle);
      }
      q[2 * i] = x;
      q[2 * i + 1] = y;
    }
  }

  /** Links on each part of the belt, and link of the pin 0 */
  private belt(crank: number) {
    const { n, chainstay, wheels } = this.d;
    const [ring, cog] = wheels;
    const top = Math.acos((cog.radius - ring.radius) / chainstay);
    const onRing = (2 * top) / ring.step;
    const onCog = (2 * Math.PI - 2 * top) / cog.step;
    return {
      top,
      onRing,
      onCog,
      run: (n - onRing - onCog) / 2,
      phase: (crank - top) / ring.step - this.first,
    };
  }

  /** A seat of the sprocket is at this angle */
  private cogAngle(crank: number): number {
    const { top, phase, run } = this.belt(crank);
    return top + (phase - run) * this.d.wheels[COG].step;
  }
}
