// The bigger city, as plain data: the roads, a park, and the ordinary buildings that
// fill the blocks between them (flats, shops, small offices). The five story places
// stay in world.ts. No three.js here, so scripts can check the layout.
//
//   - Two main roads cross at the centre (the north arm is a walking plaza to the mall).
//   - A ring road runs round the middle at RING metres out, with roads leaving town.
//   - The filler buildings are generated once from a fixed seed, so the city is the same
//     every visit, and they keep clear of roads, doors, stalls and the park.

import { seededRng } from "@/lib/engine/rng";
import { BUS_STOP, CHAI_STALL, CITY_HALF, PAVEMENT, PLACES, RING, ROAD_HALF, START, SWIGGO_HUB } from "./world";

/** A straight road: along x (east–west) or z (north–south), at a fixed z or x, from..to. */
export type Road = { axis: "x" | "z"; at: number; from: number; to: number };

const L = CITY_HALF + 45; // roads run on past the town into the haze, so traffic comes from the distance
export const ROADS: Road[] = [
  { axis: "x", at: 0, from: -L, to: L }, // the main road
  { axis: "z", at: 0, from: 0, to: L }, // south from the junction (north is the plaza)
  { axis: "x", at: -RING, from: -L, to: L }, // ring road, north side
  { axis: "x", at: RING, from: -L, to: L }, // south side
  { axis: "z", at: -RING, from: -L, to: L }, // west side
  { axis: "z", at: RING, from: -L, to: L }, // east side
];

/** Half the width of road plus pavements: nothing gets built inside this. */
export const STREET_HALF = ROAD_HALF + PAVEMENT;

/** A small park with trees and benches, south-west of the junction. */
export const PARK = { x: -15, z: 16.5, width: 14, depth: 8 };

/** True if (x, z) is on a road or its pavement (plus `margin` metres). */
export function onStreet(x: number, z: number, margin = 0) {
  return ROADS.some((r) => {
    const across = r.axis === "x" ? z : x;
    const along = r.axis === "x" ? x : z;
    return Math.abs(across - r.at) < STREET_HALF + margin && along > r.from - margin && along < r.to + margin;
  });
}

export type Decor = {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: number;
  kind: "flats" | "shop" | "office";
  sign?: string; // shop name, for shops
  face: { x: number; z: number }; // which way the front faces (towards the nearest road)
};

const COLORS = [0xc9b79c, 0xb07a5a, 0x8aa0a8, 0xd8cfc0, 0x9c8f7c, 0x7d6b5d, 0xc4a484, 0x6f7d8c, 0xd1a77a, 0x9fb0a0];
const SHOP_NAMES = ["Medical", "Kirana Store", "Xerox", "Mobile Repair", "Biryani House", "Gym", "Salon", "Bakery", "Tailor", "Sweets"];

/** Spots that must stay open (doors, stalls, the hub, where you start, the mall plaza). */
const KEEP_CLEAR = [
  ...PLACES.map((p) => ({ x: p.door.x, z: p.door.z, r: 3 })),
  { ...BUS_STOP, r: 4 },
  { ...CHAI_STALL, r: 4 },
  { ...SWIGGO_HUB, r: 4 },
  { ...START, r: 3 },
];

function fits(x: number, z: number, w: number, d: number, placed: { x: number; z: number; width: number; depth: number }[]) {
  const hw = w / 2;
  const hd = d / 2;
  // Corners and centre must be off the streets (1 m gap to the pavement).
  for (const [px, pz] of [[x, z], [x - hw, z - hd], [x + hw, z - hd], [x - hw, z + hd], [x + hw, z + hd]]) {
    if (onStreet(px, pz, 1)) return false;
  }
  if (Math.abs(x) + hw > CITY_HALF - 1 || Math.abs(z) + hd > CITY_HALF - 1) return false;
  // The plaza in front of the mall stays open.
  if (Math.abs(x) < 6 + hw && z < 0 && z > -12 - hd) return false;
  const overlaps = (o: { x: number; z: number; width: number; depth: number }, gap: number) =>
    Math.abs(x - o.x) < hw + o.width / 2 + gap && Math.abs(z - o.z) < hd + o.depth / 2 + gap;
  if (PLACES.some((p) => overlaps(p, 2.5)) || overlaps(PARK, 2) || placed.some((p) => overlaps(p, GAP - 0.1))) return false;
  return !KEEP_CLEAR.some((k) => Math.abs(x - k.x) < hw + k.r && Math.abs(z - k.z) < hd + k.r);
}

/** The direction from a building to the closest road, so shop fronts face the street. */
function faceOf(x: number, z: number) {
  let best = { d: Infinity, x: 0, z: 1 };
  for (const r of ROADS) {
    const along = r.axis === "x" ? x : z;
    if (along < r.from || along > r.to) continue;
    const d = Math.abs((r.axis === "x" ? z : x) - r.at);
    if (d < best.d) best = { d, x: r.axis === "z" ? Math.sign(r.at - x) || 1 : 0, z: r.axis === "x" ? Math.sign(r.at - z) || 1 : 0 };
  }
  return { x: best.x, z: best.z };
}

const GAP = 2.4; // lanes between buildings you can walk down

/** The free stretches of one axis between the roads that run across it (full-length roads only). */
function bands(axis: "x" | "z") {
  const cuts = ROADS.filter((r) => r.axis !== axis && r.from <= -CITY_HALF)
    .map((r) => r.at)
    .sort((p, q) => p - q);
  const out: [number, number][] = [];
  let start = -CITY_HALF + 1;
  for (const c of cuts) {
    out.push([start, c - STREET_HALF - 1]);
    start = c + STREET_HALF + 1;
  }
  out.push([start, CITY_HALF - 1]);
  return out.filter(([p, q]) => q - p > 5);
}

/**
 * Fills each block between the roads with buildings: many random tries per block, keeping
 * only those that fit. Seeded, so the result never changes.
 */
function generate(): Decor[] {
  const rng = seededRng(4242); // fixed: the same city every time
  const placed: Decor[] = [];
  for (const [x0, x1] of bands("x")) {
    for (const [z0, z1] of bands("z")) {
      // Pack the block in rows: each row has one depth, buildings of random width side by side.
      for (let rz = z0; rz < z1 - 4; ) {
        const depth = Math.min(5 + Math.round(rng() * 2), z1 - rz);
        for (let rx = x0; rx < x1 - 4; ) {
          const width = Math.min(5 + Math.round(rng() * 3), x1 - rx);
          const x = rx + width / 2;
          const z = rz + depth / 2;
          rx += width + GAP;
          if (width < 4.5 || !fits(x, z, width, depth, placed)) continue;
        const roll = rng();
        const kind: Decor["kind"] = roll < 0.55 ? "flats" : roll < 0.85 ? "shop" : "office";
        const height = kind === "office" ? 14 + Math.floor(rng() * 4) * 3 : kind === "shop" ? 4 + Math.floor(rng() * 2) * 3 : 7 + Math.floor(rng() * 4) * 3;
        placed.push({
          x,
          z,
          width,
          depth,
          height,
          color: COLORS[Math.floor(rng() * COLORS.length)],
          kind,
          sign: kind === "shop" ? SHOP_NAMES[Math.floor(rng() * SHOP_NAMES.length)] : undefined,
          face: faceOf(x, z),
        });
        }
        rz += depth + GAP;
      }
    }
  }
  return placed;
}

/** Every filler building in town. */
export const DECOR: Decor[] = generate();

// ---------- Street furniture (trees, lamps, benches) and the park's solid things ----------
// Placed here as data (not in the 3D code) so the same list both draws them and
// stops you walking through them (lib/city/move.ts).

export type Furniture = { x: number; z: number; kind: "tree" | "lamp" | "bench"; n: number; rot: number };

function furniture(): Furniture[] {
  const edge = STREET_HALF + 0.9; // just off the pavement
  const blocked = (x: number, z: number) =>
    onStreet(x, z, -0.5) || // on a road (e.g. where another road crosses)
    Math.abs(x) > CITY_HALF - 0.5 ||
    Math.abs(z) > CITY_HALF - 0.5 ||
    DECOR.some((d) => Math.abs(x - d.x) < d.width / 2 + 1 && Math.abs(z - d.z) < d.depth / 2 + 1) ||
    (Math.abs(x - PARK.x) < PARK.width / 2 + 1 && Math.abs(z - PARK.z) < PARK.depth / 2 + 1) ||
    PLACES.some((p) => Math.abs(x - p.door.x) < 2.5 && Math.abs(z - p.door.z) < 2.5) || // doors
    PLACES.some((p) => Math.abs(x - p.x) < p.width / 2 + 0.8 && Math.abs(z - p.z) < p.depth / 2 + 0.8) || // walls
    KEEP_CLEAR.some((k) => Math.hypot(x - k.x, z - k.z) < 1.8); // stalls, the hub, where you start
  const out: Furniture[] = [];
  let n = 0;
  for (const r of ROADS) {
    for (let s = Math.ceil((r.from + 1) / 6) * 6; s < r.to; s += 6) {
      for (const side of [-1, 1]) {
        const [x, z] = r.axis === "x" ? [s, r.at + side * edge] : [r.at + side * edge, s];
        if (blocked(x, z)) continue;
        const k = n++ % 3; // tree, lamp, tree, ... with a bench now and then
        const kind = k === 1 ? "lamp" : k === 2 && n % 2 === 0 ? "bench" : "tree";
        const rot = Math.abs(z) > Math.abs(x) ? (z > 0 ? Math.PI : 0) : x > 0 ? -Math.PI / 2 : Math.PI / 2;
        out.push({ x, z, kind, n, rot });
      }
    }
  }
  return out;
}

/** Every tree, lamp and bench along the streets. */
export const FURNITURE: Furniture[] = furniture();

/** The park's four corner trees, two benches facing the fountain, and the fountain. */
export const PARK_TREES = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
].map(([sx, sz]) => ({ x: PARK.x + sx * (PARK.width / 2 - 2), z: PARK.z + sz * (PARK.depth / 2 - 1.6) }));
export const PARK_BENCHES = [
  { x: PARK.x - 3.2, z: PARK.z, rot: Math.PI / 2 },
  { x: PARK.x + 3.2, z: PARK.z, rot: -Math.PI / 2 },
];
export const FOUNTAIN_RADIUS = 1.6;
