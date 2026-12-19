// The city's layout as plain data: where each building stands and who waits there.
// No three.js here, so the layout can be checked by scripts without a browser.
// Units are metres. x runs left→right, z runs top→bottom of the map (towards the camera).

import type { Card } from "@/lib/engine/types";

export type PlaceId = "home" | "office" | "cafe" | "bank" | "mall";

/** A building: a box on the ground with a sign, and a door spot where events happen. */
export type Place = {
  id: PlaceId;
  label: string; // shown on the sign
  x: number; // centre of the building
  z: number;
  width: number; // size along x
  depth: number; // size along z
  height: number;
  color: number; // wall colour (hex)
  door: { x: number; z: number }; // where the player stands to meet someone here
};

/** The city is a square: the player can walk from -HALF to +HALF on both axes. */
export const CITY_HALF = 40;

export const ROAD_HALF = 2.5; // roads are 5 m wide
export const PAVEMENT = 1.6; // pavement width on each side of a road
export const RING = 26; // the ring road runs this far out from the centre, on all four sides

/** Where the player appears at the start of each month: on the pavement, south of the junction. */
export const START = { x: 3.3, z: 10 };

/** The bus stop (where the scam stranger waits) and Raju's chai stall, beside the café. */
export const BUS_STOP = { x: 6, z: 13 };
export const CHAI_STALL = { x: -7.5, z: 10 };

/** The Swiggo hub, where you start a Delivery rush ride (a side hustle). */
export const SWIGGO_HUB = { x: -7, z: -3.4 };

/** Small solid things you can't walk through (the bus shelter and the chai cart), as rectangles. */
export const OBSTACLES = [
  { x: BUS_STOP.x, z: BUS_STOP.z + 1.8, width: 3.2, depth: 1.4 },
  { x: CHAI_STALL.x, z: CHAI_STALL.z + 1.4, width: 2.1, depth: 1.2 },
];

// Fictional brands only (see CLAUDE.md).
export const PLACES: Place[] = [
  { id: "home", label: "Home · Shanti PG", x: -13, z: -12, width: 7, depth: 6, height: 9, color: 0xb59c80, door: { x: -13, z: -8 } },
  { id: "office", label: "TechPark Tower", x: 13, z: -13, width: 8, depth: 7, height: 16, color: 0x56636f, door: { x: 13, z: -8.5 } },
  { id: "cafe", label: "Chai Tapri", x: -14, z: 6, width: 5, depth: 5, height: 4, color: 0x8a4b3d, door: { x: -10.5, z: 6 } },
  { id: "bank", label: "Bharosa Bank", x: 14, z: 6, width: 6, depth: 5, height: 7, color: 0xcfcabd, door: { x: 10, z: 6 } },
  { id: "mall", label: "ShopKart Mall", x: 0, z: -15, width: 9, depth: 5, height: 8, color: 0x434855, door: { x: 0, z: -11.5 } },
];

/**
 * Who you meet where. Mom lives in your home town, so she phones instead of waiting
 * at a building (null = a phone call that rings wherever you are).
 */
export const CHARACTER_PLACE: Record<Card["character"], PlaceId | null> = {
  Rohan: "cafe",
  "Priya from HR": "office",
  "Venkatesh uncle": "home", // he is your landlord
  Mom: null,
};

export const placeById = (id: PlaceId) => PLACES.find((p) => p.id === id)!;
