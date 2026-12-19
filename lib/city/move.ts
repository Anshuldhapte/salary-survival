// Walking with collisions, as a pure function (no three.js), so it can be tested.
// The player is a circle. Solid things are rectangles (buildings, the bus shelter, the
// chai cart, benches, and passing cars) or circles (tree trunks, lamp posts, the fountain).
// The player is pushed back out of anything they walk into, so they slide along it.

import { CITY_HALF, OBSTACLES, PLACES } from "./world";
import { DECOR, FOUNTAIN_RADIUS, FURNITURE, PARK, PARK_BENCHES, PARK_TREES } from "./layout";

export const PLAYER_RADIUS = 0.5;

export type Rect = { x: number; z: number; width: number; depth: number };
export type Circle = { x: number; z: number; r: number };

const TRUNK = 0.45; // trees: you bump into the trunk, not the leaves
const POST = 0.2; // lamp posts

/** A bench as a rectangle: long side across the way it faces. */
const benchRect = (x: number, z: number, rot: number): Rect =>
  Math.abs(Math.sin(rot)) > 0.5 ? { x, z, width: 0.7, depth: 1.7 } : { x, z, width: 1.7, depth: 0.7 };

const SOLID_RECTS: Rect[] = [
  ...PLACES,
  ...OBSTACLES,
  ...DECOR,
  ...FURNITURE.filter((f) => f.kind === "bench").map((f) => benchRect(f.x, f.z, f.rot)),
  ...PARK_BENCHES.map((b) => benchRect(b.x, b.z, b.rot)),
];
const SOLID_CIRCLES: Circle[] = [
  ...FURNITURE.filter((f) => f.kind !== "bench").map((f) => ({ x: f.x, z: f.z, r: f.kind === "tree" ? TRUNK : POST })),
  ...PARK_TREES.map((t) => ({ ...t, r: TRUNK })),
  { x: PARK.x, z: PARK.z, r: FOUNTAIN_RADIUS },
];

/**
 * Moves the player by (dx, dz) and pushes them back out of anything solid.
 * `moving` = solid things that move (cars, autos, the cow), passed in each frame.
 */
export function moveWithCollisions(x: number, z: number, dx: number, dz: number, moving: Rect[] = []) {
  let nx = clamp(x + dx, -CITY_HALF, CITY_HALF);
  let nz = clamp(z + dz, -CITY_HALF, CITY_HALF);

  for (const p of moving.length ? [...SOLID_RECTS, ...moving] : SOLID_RECTS) {
    // Closest point of the rectangle to the player's centre.
    const cx = clamp(nx, p.x - p.width / 2, p.x + p.width / 2);
    const cz = clamp(nz, p.z - p.depth / 2, p.z + p.depth / 2);
    const ox = nx - cx;
    const oz = nz - cz;
    const dist = Math.hypot(ox, oz);
    if (dist >= PLAYER_RADIUS) continue; // not touching
    if (dist > 0) {
      // Push out along the line from the edge to the player.
      nx = cx + (ox / dist) * PLAYER_RADIUS;
      nz = cz + (oz / dist) * PLAYER_RADIUS;
    } else {
      // Centre inside (a car drove into you): push out through the nearest side.
      const left = nx - (p.x - p.width / 2);
      const right = p.x + p.width / 2 - nx;
      const top = nz - (p.z - p.depth / 2);
      const bottom = p.z + p.depth / 2 - nz;
      const m = Math.min(left, right, top, bottom);
      if (m === left) nx = p.x - p.width / 2 - PLAYER_RADIUS;
      else if (m === right) nx = p.x + p.width / 2 + PLAYER_RADIUS;
      else if (m === top) nz = p.z - p.depth / 2 - PLAYER_RADIUS;
      else nz = p.z + p.depth / 2 + PLAYER_RADIUS;
    }
  }
  for (const c of SOLID_CIRCLES) {
    const ox = nx - c.x;
    const oz = nz - c.z;
    const dist = Math.hypot(ox, oz);
    const min = c.r + PLAYER_RADIUS;
    if (dist >= min) continue;
    if (dist === 0) {
      nx = c.x + min;
      continue;
    }
    nx = c.x + (ox / dist) * min;
    nz = c.z + (oz / dist) * min;
  }
  return { x: nx, z: nz };
}

/** Straight-line distance on the ground. */
export const groundDistance = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
