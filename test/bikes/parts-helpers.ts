import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Bike, type PartName } from "../../src/bike/bike.ts";
import { trace } from "../../src/cad/outlines.ts";
import { solidsOf } from "../../src/cad/solids.ts";
import { computeGeometry, type BikeStyle } from "../../src/geometry.ts";
import { roadParts } from "../../src/groupsets.ts";
import {
  barKind,
  misfit,
  mountPart,
  mountedParts,
  partsFor,
  type Parts,
  type PartSlot,
} from "../../src/parts.ts";
import { PRESETS, startState, type Preset } from "../../src/presets.ts";
import { fitSaddle, saddleLimits } from "../../src/saddle.ts";
import { RoadDrive } from "../../src/sim/road/drive.ts";

/* Every part which can be chosen is built, on every frame which accepts it */

/** In several files, as they run at the same time */
export function checkParts(style: BikeStyle, half: 0 | 1): void {
  const presets = PRESETS.filter((preset) => preset.style === style);
  [undefined, ...presets]
    .filter((_, i) => i % 2 === half)
    .forEach((preset) => checkFrame(style, preset));
}

function checkFrame(style: BikeStyle, preset?: Preset): void {
  const name = preset?.name ?? `custom ${style}`;
  const state = startState(style, preset);
  const own = state.bikes[style];
  const { model, params } = own;
  const geometry = computeGeometry(params);
  const parts = roadParts(state.road);
  const drive = new RoadDrive();
  drive.configure(geometry, parts, 1, 5);
  // Its slots are private
  const bike = new Bike() as any;
  const checked = new Set<unknown>();

  const spec = () => {
    const fitted = mountedParts(style, own);
    return {
      style,
      model,
      params,
      geometry,
      cockpit: own.cockpit,
      fitted,
      saddleHeight: fitSaddle(style, model, params, own.saddleHeight, fitted),
      chainring: state.chainring,
      slot: state.slot,
      sprocket: state.sprocket,
      parts,
      mechanism: drive.mechanism,
      paint: own.paint,
    };
  };
  /** Only what changes: the frame and the cables are slow */
  const build = (...names: PartName[]) => {
    for (const part of bike.parts(spec())) {
      if (names.includes(part.name)) part.build();
    }
    bike.traverse((o: THREE.Object3D) => {
      if (!(o instanceof THREE.Mesh)) return;
      const position = o.geometry.getAttribute("position");
      if (checked.has(position)) return;
      checked.add(position);
      const known = (position.array as Float32Array).every(Number.isFinite);
      assert.ok(known, JSON.stringify(own.parts));
    });
    if (style === "track") bike.placeTrack(spec());
    else bike.placeRoad(spec());
  };
  const fitting = <S extends PartSlot>(slot: S): Parts[S][] =>
    partsFor(slot, style, model).filter(
      (part) => misfit(slot, part, style, model) === null,
    );
  const mount = <S extends PartSlot>(slot: S, part: Parts[S]) =>
    mountPart(style, own, slot, part);

  test(`every bar and every stem are built on the ${name}`, () => {
    const check = () => {
      const box = new THREE.Box3().setFromObject(bike.cockpit);
      const half = own.cockpit.barWidth / 2;
      // As wide as asked, on both sides
      for (const side of [-box.min.z, box.max.z]) {
        const known = side > half - 5 && side < half + 80;
        assert.ok(known, JSON.stringify(own.parts));
      }
    };
    const bars = fitting("bar");
    for (const bar of bars) {
      mount("bar", bar);
      build("cockpit", "cables");
      check();
    }
    // Each one with another bar
    const separate = bars.filter((bar) => barKind(bar) !== "integrated");
    fitting("stem").forEach((stem, i) => {
      if (!separate.length) return;
      mount("bar", separate[i % separate.length]);
      mount("stem", stem);
      build("cockpit");
      check();
    });
    mount("bar", partsFor("bar", style, model)[0]);
    mount("stem", partsFor("stem", style, model)[0]);
  });

  test(`every saddle has the asked height on the ${name}`, () => {
    const { bb, seatAxis } = geometry;
    const check = () => {
      build("saddle", "seatpost");
      const { fitted, saddleHeight } = spec();
      const [min, max] = saddleLimits(style, model, params, fitted);
      assert.ok(min <= saddleHeight && saddleHeight <= max);
      const { reach } = trace({
        solids: [bike.saddle, bike.seatpost].flatMap((slot) =>
          solidsOf("COCKPIT", slot),
        ),
        views: [],
        axis: { ...bb, dx: seatAxis.x, dy: seatAxis.y },
      });
      const gap = Math.abs(reach - saddleHeight);
      assert.ok(gap < 1.5, `${JSON.stringify(own.parts)}: ${gap}`);
    };
    // The ones of the frame come first
    const saddles = fitting("saddle");
    for (const saddle of saddles) {
      mount("saddle", saddle);
      check();
    }
    fitting("seatpost").forEach((post, i) => {
      mount("seatpost", post);
      mount("saddle", saddles[(3 * i) % saddles.length]);
      check();
    });
    mount("seatpost", partsFor("seatpost", style, model)[0]);
    mount("saddle", saddles[0]);
  });

  test(`every wheel, crankset and pedal is built on the ${name}`, () => {
    for (const slot of ["wheels", "crankset", "pedals"] as const) {
      for (const part of fitting(slot)) {
        mount(slot, part);
        build("frontWheel", "rearWheel", "crankset", "sprocket", "pedals");
      }
    }
  });
}
