import * as THREE from "three";
import { TRACK_CHAIN_LINE, pitchRadius } from "../../sim/chain.ts";
import { type Drawing, arcDecal, artwork, decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { HUB_FACE, PEDAL_FACE, addCups } from "../road/drivetrain.ts";
import { polygonField } from "../sculpt.ts";
import {
  type Field,
  Part,
  addSocketHead,
  blend,
  circlePath,
  disc,
  relief,
  roundOff,
  turned,
  v3,
} from "../shapes.ts";
import { teethShape } from "../teeth.ts";
import { plate, roundPath, stamped } from "../tubes.ts";
import { HALF, boltCircle } from "./drivetrain.ts";

/*
 * Crankset of the modern track bikes: full chainring on a solid disc, faceted
 * arms milled in aluminium, large axle in outboard bearings
 */

const { lerp, smoothstep } = THREE.MathUtils;
const STEP = (2 * Math.PI) / 5;

/** Outer face of the chainring, next to its teeth and inside */
const TEETH_FACE = TRACK_CHAIN_LINE + HALF;
const RING_FACE = TEETH_FACE + 1.7;
/** From the pitch circle to the thick part, which has room for the bolts */
const WEB = 8.5;
/** Radius of the end of the arm around the axle, and of the hole in it */
const EYE = 25.5;
const BORE = 14.2;
/** Width of the slopes along the arm */
const SLOPE = 9.5;

const logo = "italic 800 $px sans-serif";

/** Full plate, only open in the middle, thicker inside of the chain */
function addChainring(part: Part, m: Materials, teeth: number, bolts: number) {
  const radius = pitchRadius(teeth);
  const open = bolts - 8;
  const toothed = teethShape(teeth, undefined, "chainring");
  toothed.holes.push(roundPath(open, 96));
  part.solid(
    stamped(toothed, TRACK_CHAIN_LINE - HALF, TEETH_FACE, {
      chamfer: 0.6,
      curveSegments: 6,
    }),
    m.crank,
  );
  const web = radius - WEB;
  const body = new THREE.Shape(roundPath(web, 128).getPoints());
  body.holes.push(roundPath(open, 96));
  const places = Array.from({ length: 5 }, (_, i) => {
    const a = (i + 0.5) * STEP;
    return v3(bolts * Math.cos(a), bolts * Math.sin(a), TEETH_FACE);
  });
  for (const { x, y } of places) body.holes.push(circlePath(x, y, 6));
  part.solid(plate(body, TEETH_FACE - 0.6, RING_FACE, 0.5, 6), m.crank);
  for (const place of places) {
    addSocketHead(part, place, v3(0, 0, 1), [5.2, 1.1], [m.black, m.pit]);
  }

  const middle = (open + web) / 2;
  const band = web - open;
  const print = (
    text: string,
    angle: number,
    place: number,
    height: number,
    font = logo,
  ) =>
    part.add(
      arcDecal(text, angle, place, 1, () => RING_FACE, {
        height,
        color: "#e4e6e8",
        font,
      }),
    );
  const thin = "300 $px sans-serif";
  print("BIKE3D", 2 * STEP, middle, Math.min(15, band * 0.6));
  print("TRACK", -STEP, middle, Math.min(9, band * 0.4), thin);
  print(teeth + "T", STEP, middle - band * 0.06, Math.min(9, band * 0.4), thin);
  if (band < 20) return;
  const size = `${2 * bolts} BCD  1/8"  7075 T6 CNC`;
  print(size, STEP, web - 3.2, 3, "600 $px sans-serif");
}

/** Solid disc instead of arms; the chainring is screwed on tabs behind it */
function addDisc(part: Part, m: Materials, bolts: number, tabs: number) {
  const edge = bolts - 8.4;
  part.solid(
    turned(
      [
        // Room for the bearing cup
        [24.4, TRACK_CHAIN_LINE - HALF - 1],
        [edge, TRACK_CHAIN_LINE - HALF - 1],
        [edge, RING_FACE - 0.4],
        [edge - 0.4, RING_FACE],
        [Math.min(37, edge - 1.5), RING_FACE + 1.4],
        [Math.min(30, edge - 3), RING_FACE + 2.6],
        [26, RING_FACE + 5],
        [24, RING_FACE + 7.5],
        [12, RING_FACE + 7.5],
        [12, 47.6],
        [24.4, 47.6],
      ],
      { segments: 96, crease: 0.4 },
    ),
    m.anodized,
  );
  const outline: Field = (x, y) => {
    const a = Math.atan2(y, x) - STEP / 2;
    const off = (a - Math.round(a / STEP) * STEP) * Math.hypot(x, y);
    const tab = Math.min(tabs - Math.hypot(x, y), 8.5 - Math.abs(off));
    return Math.min(
      blend(edge + 3.5 - Math.hypot(x, y), tab, 6),
      Math.hypot(x, y) - 30,
    );
  };
  const back = TRACK_CHAIN_LINE - HALF;
  part.solid(
    relief(outline, [-tabs - 2, -tabs - 2, tabs + 2, tabs + 2], {
      top: () => back,
      bottom: (x, y) => back - 2.6 + roundOff(outline(x, y), 0.8),
      edges: [0.8],
    }),
    m.anodized,
  );
}

/** Fine grooves across the lower slope of the arm */
const GROOVES: Drawing = {
  name: "grooves of a crank arm",
  aspect: 15,
  draw(ctx, width, height) {
    const count = 44;
    const pitch = (width - height) / count;
    for (let i = 0; i <= count; i++) {
      // Slanted ends
      const x = i * pitch;
      for (const [color, dx] of [
        ["#020203", 0],
        ["#4a4d52", 0.42],
      ] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = pitch * (dx ? 0.16 : 0.42);
        ctx.beginPath();
        ctx.moveTo(x + (dx + 0.3) * pitch, 0);
        ctx.lineTo(x + (dx + 0.3) * pitch + height * 0.6, height);
        ctx.stroke();
      }
    }
  },
};

/** On the x axis, the same on both sides */
function createArm(m: Materials, length: number): Part {
  const arm = new Part();
  const end = length + 15.5;
  const body = polygonField(
    [
      [0, -20],
      [end, -16.6],
      [end, 16.6],
      [0, 20],
    ],
    8,
  );
  const outline: Field = (x, y) =>
    blend(body(x, y), EYE - Math.hypot(x, y), 12);
  const inside: Field = (x, y) =>
    Math.min(
      outline(x, y),
      Math.hypot(x - length, y) - 8.4,
      Math.hypot(x, y) - BORE,
    );
  /** Grows from the flat middle to the edge, its start is rounded */
  const down = (d: number) => {
    const t = SLOPE - d;
    return Math.abs(t) < 1.2 ? (t + 1.2) ** 2 / 4.8 : Math.max(0, t);
  };
  const outer = (x: number) =>
    lerp(HUB_FACE, PEDAL_FACE, smoothstep(x, 5, length * 0.8));
  const top: Field = (x, y) => {
    const d = outline(x, y);
    // Flat around the pedal
    const flat = smoothstep(x, length - 34, length - 16);
    const slope = lerp(0.42, 0.12, flat);
    return outer(x) - down(d) * slope - roundOff(d, 1.2);
  };
  arm.solid(
    relief(inside, [-27, -27, end + 3, 27], {
      top,
      bottom: (x, y) =>
        lerp(HUB_FACE - 14.8, PEDAL_FACE - 12.5, smoothstep(x, 20, 80)) +
        roundOff(outline(x, y), 2),
      step: 1.4,
      edges: [0.5, 1.2],
    }),
    m.crank,
  );
  const on = (x: number, y: number) => v3(x, y, top(x, y) + 0.14);
  arm.add(
    decal("BIKE3D", (x, y) => on(length * 0.44 + x, y + 1), {
      height: 15,
      color: "#8d9095",
      font: logo,
    }),
  );
  const [from, to] = [EYE + 22, length - 30];
  arm.add(
    artwork(
      GROOVES,
      (x, y) => {
        const along = (from + to) / 2 + x;
        const edge = -lerp(20, 16.6, along / end);
        return on(along, edge + 5.2 + y);
      },
      6.4,
      to - from,
    ),
  );

  // Bolt of the axle, in a recess
  arm.solid(
    turned(
      [
        [0, HUB_FACE - 9],
        [BORE + 0.2, HUB_FACE - 9],
        [BORE + 0.2, HUB_FACE - 1.6],
        [BORE - 0.6, HUB_FACE - 1],
        [9.4, HUB_FACE - 1],
        [8.8, HUB_FACE - 1.8],
        [8.8, HUB_FACE - 3.4],
        [0, HUB_FACE - 3.4],
      ],
      { segments: 48, crease: 0.4 },
    ),
    m.black,
  );
  const seat = v3(0, 0, HUB_FACE - 3.4);
  addSocketHead(arm, seat, v3(0, 0, 1), [8, 1.4], [m.steel, m.pit]);
  for (const [text, angle] of [
    ["TIGHTEN 35 Nm", Math.PI / 2],
    ["10 mm", -Math.PI / 2],
  ] as const) {
    arm.add(
      arcDecal(text, angle, 11.6, 1, () => HUB_FACE - 1, {
        height: 2,
        color: "#b9bcc0",
      }),
    );
  }
  // Insert for the pedal
  arm.solid(
    turned(
      [
        [7.2, PEDAL_FACE - 12.8],
        [9, PEDAL_FACE - 12.8],
        [9, PEDAL_FACE - 0.6],
        [7.8, PEDAL_FACE - 0.6],
        [7.2, PEDAL_FACE - 1.2],
      ],
      { segments: 32 },
    ).translate(length, 0, 0),
    m.steel,
  );
  return arm;
}

export function createDiscCrankset(
  m: Materials,
  teeth: number,
  crankLength: number,
): Part {
  const part = new Part();
  const bolts = Math.min(boltCircle(teeth) / 2, pitchRadius(teeth) - WEB - 7.5);
  addChainring(part, m, teeth, bolts);
  addDisc(part, m, bolts, Math.min(bolts + 7, pitchRadius(teeth) - 7));

  // Axle, bearing cups up to the shell, and the rings which preload them
  part.solid(disc(12, -60, 60), m.alloy);
  addCups(part, m);
  for (const side of [1, -1]) {
    const around = new Part();
    around.solid(disc(21.6, 34.6, 39.2, { chamfer: 0.2 }), m.anodized);
    around.solid(disc(17.4, 47.3, 51.6, { chamfer: 0.6 }), m.anodized);
    const arm = createArm(m, crankLength);
    around.add(arm);
    if (side < 0) around.rotation.y = Math.PI;
    part.add(around);
  }
  return part;
}
