import assert from "node:assert/strict";
import { ROAD_PARAMS as BIKE, computeGeometry } from "../../src/geometry.ts";
import { GROUPSETS, roadParts } from "../../src/groupsets.ts";
import type { Effort } from "../../src/sim/effort.ts";
import { RoadDrive } from "../../src/sim/road/drive.ts";

export const geometry = computeGeometry(BIKE);
const { id: groupset, usual } = GROUPSETS.find((g) => g.id === "shimano-105")!;
export const parts = roadParts({ groupset, ...usual });
export const EASIEST = parts.cassette.length - 1;

interface Bike {
  step(dt: number, effort: Effort): void;
}

export function ride(bike: Bike, seconds: number, effort: Effort): void {
  for (let i = 0; i < seconds * 60; i++) bike.step(1 / 60, effort);
}

export function createRoad(
  ring: number,
  cog: number,
  effort: Effort,
): RoadDrive {
  const drive = new RoadDrive();
  drive.configure(geometry, parts, ring, cog);
  drive.launch(effort);
  return drive;
}

export const rpm = (drive: { crankSpeed: number }) =>
  (drive.crankSpeed * 30) / Math.PI;
export const speed = (drive: RoadDrive) =>
  (drive.pose.wheelSpeed * geometry.wheelRadius) / 1000;

/** Weight, tires and air of 83 kg, W; m/s */
export function neededPower(v: number, grade: number): number {
  const weight = 83 * 9.81 * (grade / Math.hypot(1, grade) + 0.004);
  return (weight + (1.225 * 0.32 * v * v) / 2) * v;
}

export const near = (value: number, expected: number, by: number) =>
  assert.ok(Math.abs(value - expected) <= by, `${value}, not ${expected}`);
