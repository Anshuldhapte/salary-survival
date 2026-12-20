// Things that move on their own: cars and autos on the roads, people on the pavements,
// and one cow taking its time. Pure decoration: none of it touches the game's numbers.
//
// Traffic follows ONE fixed circuit, keeping LEFT as in India. Every vehicle starts
// parked inside the depot at the town's west gate. They leave one at a time, drive a
// loop of the town (ring road, the south road, the main road), then drive back into the
// depot, wait a moment, and go round again. Nothing ever appears out of thin air.
// A vehicle stops for you if you stand in front of it, and for any vehicle ahead of it.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CITY_HALF, RING } from "@/lib/city/world";
import type { Rect } from "@/lib/city/move";
import { makePerson, type Person } from "./people";
import { makeProp, type ModelName, type PropName } from "./models";
import { PAVEMENT, ROAD_HALF } from "./props";

type P = { x: number; z: number };

const LANE = 1.2; // a lane's centre is this far left of the road's centre line
const CORNER = 3.5; // corners are rounded over this many metres, so turns look smooth
const CAR_HALF = 1.9;
const VEHICLES = 10;
const RELEASE_GAP = 2.5; // seconds between two vehicles leaving the depot
const DWELL = 4; // seconds a vehicle rests in the depot before its next lap
const DEPOT_DOOR = -(CITY_HALF - 1); // x of the depot's doorway; anything west of it is inside

// The circuit along road centre lines, starting inside the depot and ending back there.
// It turns left at every corner (the easy turn when you drive on the left).
const CENTRE: P[] = [
  { x: DEPOT_DOOR - 6, z: 0 }, // inside the depot
  { x: -RING, z: 0 }, // out along the main road to the west ring road
  { x: -RING, z: RING }, // south down the west side
  { x: 0, z: RING }, // east along the south side
  { x: 0, z: 0 }, // north up the south road to the main junction
  { x: RING, z: 0 }, // east along the main road
  { x: RING, z: -RING }, // north up the east side
  { x: -RING, z: -RING }, // west along the north side
  { x: -RING, z: 0 }, // south down the west side, back to the depot road
  { x: DEPOT_DOOR - 6, z: 0 }, // and back in through the door
];

/** The left-hand side of a direction of travel (facing +x, left is -z; facing +z, left is +x). */
const leftOf = (a: P, b: P): P => {
  const dx = Math.sign(b.x - a.x);
  const dz = Math.sign(b.z - a.z);
  return { x: dz, z: -dx };
};

/** The circuit moved into the left lane, with each corner rounded into a short curve. */
function buildPath(): { pts: P[]; dist: number[] } {
  const n = CENTRE.length;
  const lane: P[] = CENTRE.map((p, i) => {
    // A corner moves by both roads' left offsets; the two ends move by their one road's.
    const a = i > 0 ? leftOf(CENTRE[i - 1], p) : { x: 0, z: 0 };
    const b = i < n - 1 ? leftOf(p, CENTRE[i + 1]) : { x: 0, z: 0 };
    const sx = i === 0 ? b.x : i === n - 1 ? a.x : a.x + b.x;
    const sz = i === 0 ? b.z : i === n - 1 ? a.z : a.z + b.z;
    return { x: p.x + LANE * sx, z: p.z + LANE * sz };
  });
  // The two ends sit in opposite lanes inside the depot: join them with a hidden U-turn.
  const pts: P[] = [lane[0]];
  for (let i = 1; i < n - 1; i++) {
    const [a, v, b] = [lane[i - 1], lane[i], lane[i + 1]];
    const toA = { x: Math.sign(a.x - v.x), z: Math.sign(a.z - v.z) };
    const toB = { x: Math.sign(b.x - v.x), z: Math.sign(b.z - v.z) };
    // A quadratic curve from just before the corner to just after it, bent by the corner.
    const s = { x: v.x + toA.x * CORNER, z: v.z + toA.z * CORNER };
    const e = { x: v.x + toB.x * CORNER, z: v.z + toB.z * CORNER };
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const u = 1 - t;
      pts.push({ x: u * u * s.x + 2 * u * t * v.x + t * t * e.x, z: u * u * s.z + 2 * u * t * v.z + t * t * e.z });
    }
  }
  pts.push(lane[n - 1]);
  const dist = [0];
  for (let i = 1; i < pts.length; i++) dist.push(dist[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  return { pts, dist };
}
const PATH = buildPath();
const LENGTH = PATH.dist[PATH.dist.length - 1];

/** The point s metres along the circuit. */
function pointAt(s: number): P {
  const d = PATH.dist;
  const c = Math.max(0, Math.min(LENGTH, s));
  let i = 1;
  while (i < d.length - 1 && d[i] < c) i++;
  const t = (c - d[i - 1]) / Math.max(1e-6, d[i] - d[i - 1]);
  const a = PATH.pts[i - 1];
  const b = PATH.pts[i];
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

type Vehicle = {
  s: number; // metres along the circuit
  speed: number;
  cruise: number;
  wait: number; // seconds left to rest in the depot (it leaves when this reaches 0 and the way is clear)
  isAuto: boolean;
  phase: number;
  group: THREE.Group;
  wheels: THREE.Object3D[];
  pos: P;
  heading: P; // unit direction of travel
};
type Walker = { person: Person; axis: "x" | "z"; offset: number; from: number; to: number; s: number; dir: 1 | -1; speed: number; phase: number };

export function createTraffic(scene: THREE.Scene) {
  scene.add(makeDepot());

  // ---- Vehicles: all start parked in the depot and leave in turn; every third is an auto ----
  const vehicles: Vehicle[] = [];
  const carColors = [0xef4444, 0xf8fafc, 0x2563eb, 0x0f172a, 0x9ca3af];
  const carModels: PropName[] = ["car_hatchback", "car_taxi_q", "car_taxi_kay"];
  for (let n = 0; n < VEHICLES; n++) {
    const isAuto = n % 3 === 1;
    const { group, wheels } = isAuto ? makeAuto() : makeCar(carColors[n % carColors.length]);
    // Cars: the box car shows until the real model loads, then the model replaces it.
    if (!isAuto) swapIn(group, carModels[n % carModels.length], 3.8);
    group.visible = false; // parked inside the depot
    scene.add(group);
    // Each driver cruises a little faster or slower, so traffic doesn't move in lockstep.
    const cruise = isAuto ? 4.2 : 5.2 + (n % 4) * 0.35;
    vehicles.push({ s: 0, speed: 0, cruise, wait: 1 + n * RELEASE_GAP, isAuto, phase: n * 1.7, group, wheels, pos: pointAt(0), heading: { x: 1, z: 0 } });
  }

  // ---- People walking up and down the pavements ----
  const side = ROAD_HALF + PAVEMENT / 2;
  const shirts = [0xf59e0b, 0x10b981, 0xef4444, 0x6366f1, 0xf472b6, 0x0ea5e9];
  const models: ModelName[] = ["woman_casual", "man_beach", "woman_punk", "man_worker", "woman_casual2", "man_hoodie"];
  const walkers: Walker[] = [
    ["x", side, -20, -6],
    ["x", -side, 6, 20],
    ["z", side, -10, -5],
    ["z", -side, 6, 18],
    ["x", -side, -18, -7],
    ["x", side, 8, 19],
    // Out on the ring road.
    ["x", -RING - side, -20, 10],
    ["z", RING + side, -15, 15],
    ["x", RING + side, -10, 20],
    ["z", -RING - side, -20, 5],
  ].map(([axis, offset, from, to], i) => {
    const person = makePerson({ shirt: shirts[i % shirts.length], model: models[i % models.length] }, i + 1);
    scene.add(person.group);
    return { person, axis: axis as "x" | "z", offset: offset as number, from: from as number, to: to as number, s: (from as number) + 2, dir: 1, speed: 1.2 + (i % 3) * 0.2, phase: i };
  });

  // ---- The cow ----
  const cow = makeCow();
  let cowMixer: THREE.AnimationMixer | null = null;
  makeProp("cow", 2.1)
    .then(({ holder, mixer, clips, alongX }) => {
      if (alongX) holder.rotation.y = Math.PI / 2;
      cow.children.forEach((c) => (c.visible = false));
      cow.add(holder);
      if (mixer && clips.Walk) {
        mixer.clipAction(clips.Walk).setEffectiveTimeScale(0.4).play();
        cowMixer = mixer;
      }
    })
    .catch(() => {});
  cow.position.set(-7, 0, -(ROAD_HALF + PAVEMENT + 1.2));
  scene.add(cow);
  let cowDir = 1;

  /** Is `o` just ahead of `v`, in its path? (Used to queue, and to stop for the player.) */
  const ahead = (v: Vehicle, o: P, reach: number, width: number) => {
    const dx = o.x - v.pos.x;
    const dz = o.z - v.pos.z;
    const along = dx * v.heading.x + dz * v.heading.z;
    const across = Math.abs(dx * v.heading.z - dz * v.heading.x);
    return along > 0.1 && along < reach && across < width;
  };

  const update = (dt: number, time: number, player: { x: number; z: number }, animate: boolean) => {
    for (const v of vehicles) {
      const parked = v.s === 0;
      if (parked) {
        // Resting in the depot. Leave once the rest is over and the doorway is clear.
        v.wait -= dt;
        const doorClear = !vehicles.some((o) => o !== v && o.s > 0 && o.s < CAR_HALF * 2 + 5);
        if (v.wait > 0 || !doorClear) continue;
        v.s = 0.01;
      }
      // Stop for the player standing in front, or queue behind whoever is ahead.
      // Ties at crossings (two vehicles each "ahead" of the other) go to the one further round.
      const blocked =
        ahead(v, player, 4.5, 1.6) ||
        vehicles.some((o) => o !== v && o.s > 0 && ahead(v, o.pos, CAR_HALF * 2 + 2, 1.5) && !(ahead(o, v.pos, CAR_HALF * 2 + 2, 1.5) && o.s < v.s));
      const target = blocked ? 0 : v.cruise;
      // Pull away gently, brake a bit faster: real drivers do both, and it reads as weight.
      const rate = target < v.speed ? 3.5 : 1.4;
      v.speed += (target - v.speed) * Math.min(1, dt * rate);
      v.s += v.speed * dt;
      if (v.s >= LENGTH) {
        // Back inside the depot: park, rest, then go round again.
        v.s = 0;
        v.speed = 0;
        v.wait = DWELL;
        v.group.visible = false;
        v.pos = pointAt(0);
        continue;
      }
      v.pos = pointAt(v.s);
      // Face along the road: look a little ahead and a little behind, so turns are smooth.
      const f = pointAt(v.s + 1.2);
      const b = pointAt(v.s - 1.2);
      const len = Math.hypot(f.x - b.x, f.z - b.z) || 1;
      v.heading = { x: (f.x - b.x) / len, z: (f.z - b.z) / len };
      v.group.rotation.y = Math.atan2(v.heading.x, v.heading.z);
      // Hidden while inside the depot building; seen as soon as it rolls out of the door.
      v.group.visible = v.pos.x > DEPOT_DOOR - 0.5;
      // Autos bounce and sway on their three wheels; cars ride smoother. Only while moving.
      const moving = Math.min(1, v.speed / 3);
      v.phase += dt * (v.isAuto ? 14 : 9) * moving;
      const bob = animate ? Math.sin(v.phase) * (v.isAuto ? 0.035 : 0.012) * moving : 0;
      v.group.position.set(v.pos.x, bob, v.pos.z);
      v.group.rotation.z = animate && v.isAuto ? Math.sin(v.phase * 0.5) * 0.025 * moving : 0;
      for (const w of v.wheels) w.rotation.x += (v.speed * dt) / 0.3;
    }

    for (const w of walkers) {
      w.s += w.dir * w.speed * dt;
      if (w.s > w.to || w.s < w.from) w.dir = w.dir === 1 ? -1 : 1; // turn round at the end
      const x = w.axis === "x" ? w.s : w.offset;
      const z = w.axis === "x" ? w.offset : w.s;
      w.person.group.position.set(x, 0, z);
      w.person.group.rotation.y = w.axis === "x" ? (w.dir * Math.PI) / 2 : w.dir === 1 ? 0 : Math.PI;
      w.phase += dt * w.speed * 5;
      w.person.walk(w.phase, animate ? 1 : 0);
      w.person.tick(dt);
    }

    // The cow ambles a few metres one way, then back.
    cow.position.x += cowDir * 0.3 * dt;
    if (cow.position.x > -4 || cow.position.x < -10) cowDir = -cowDir;
    cow.rotation.y = (cowDir * Math.PI) / 2;
    if (animate) cow.children[1].rotation.x = Math.sin(time * 1.5) * 0.15; // head nods (box cow)
    if (animate) cowMixer?.update(dt);
  };

  /** Where the vehicles and the cow are right now, as rectangles you can't walk into. */
  const solids = (): Rect[] => {
    const out: Rect[] = vehicles
      .filter((v) => v.group.visible)
      .map((v) =>
        Math.abs(v.heading.x) > Math.abs(v.heading.z)
          ? { x: v.pos.x, z: v.pos.z, width: CAR_HALF * 2, depth: 1.8 }
          : { x: v.pos.x, z: v.pos.z, width: 1.8, depth: CAR_HALF * 2 },
      );
    out.push({ x: cow.position.x, z: cow.position.z, width: 2.1, depth: 0.9 }); // the cow walks along x
    return out;
  };

  return { update, solids };
}

/**
 * The depot at the town's west gate, where every vehicle enters and leaves.
 * A long shed across the main road with an open, dark doorway facing the town.
 */
function makeDepot() {
  const g = new THREE.Group();
  const wall = new THREE.MeshStandardMaterial({ color: 0xc9b79c, roughness: 0.9 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x8a4b32, roughness: 0.8 });
  const dark = new THREE.MeshBasicMaterial({ color: 0x15171c });
  const front = DEPOT_DOOR - 0.3; // the face with the doorway
  const deep = 10;
  const cx = front - deep / 2;
  // Back and side walls, then the front wall in two pieces either side of the doorway.
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.2, 11), wall);
  back.position.set(front - deep, 2.1, 0);
  const sideN = new THREE.Mesh(new THREE.BoxGeometry(deep, 4.2, 0.4), wall);
  sideN.position.set(cx, 2.1, -5.5);
  const sideS = sideN.clone();
  sideS.position.z = 5.5;
  const leftOfDoor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.2, 2.2), wall);
  leftOfDoor.position.set(front, 2.1, -4.4);
  const rightOfDoor = leftOfDoor.clone();
  rightOfDoor.position.z = 4.4;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 6.6), wall);
  lintel.position.set(front, 3.65, 0);
  // Dark inside, so vehicles seem to vanish into shadow as they drive in.
  const inside = new THREE.Mesh(new THREE.BoxGeometry(deep - 0.5, 3.1, 10.4), dark);
  inside.position.set(cx - 0.1, 1.55, 0);
  const top = new THREE.Mesh(new THREE.BoxGeometry(deep + 1, 0.35, 12), roof);
  top.position.set(cx, 4.35, 0);
  // A striped sign over the door, so it reads as a depot, not a wall.
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.7, 4.5), new THREE.MeshStandardMaterial({ color: 0xf2c218 }));
  sign.position.set(front + 0.3, 3.7, 0);
  g.add(back, sideN, sideS, leftOfDoor, rightOfDoor, lintel, inside, top, sign);
  g.traverse((o) => (o.castShadow = o.receiveShadow = true));
  return g;
}

// ---------- Models ----------

/** Replaces a box vehicle with a real model once it has loaded (keeps the box if it fails). */
export function swapIn(group: THREE.Group, name: PropName, length: number) {
  makeProp(name, length)
    .then(({ holder, alongX }) => {
      if (alongX) holder.rotation.y = Math.PI / 2; // make it face +z like the box car
      group.children.forEach((c) => (c.visible = false));
      group.add(holder);
    })
    .catch(() => {});
}

function wheel(x: number, z: number, r = 0.3) {
  const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0x111111 }));
  w.rotation.z = Math.PI / 2;
  const holder = new THREE.Group(); // spin the holder around x; the cylinder stays on its side
  holder.position.set(x, r, z);
  holder.add(w);
  return holder;
}

/** A small hatchback, facing +z. */
export function makeCar(color: number) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 3.4), paint);
  body.position.y = 0.6;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 1.9), new THREE.MeshStandardMaterial({ color: 0x9fc3de }));
  cabin.position.set(0, 1.1, -0.2);
  const wheels = [wheel(-0.85, 1.1), wheel(0.85, 1.1), wheel(-0.85, -1.1), wheel(0.85, -1.1)];
  body.castShadow = cabin.castShadow = true;
  g.add(body, cabin, ...wheels);
  return { group: g, wheels };
}

/**
 * An auto-rickshaw, built from rounded shapes: green tub, yellow canvas hood,
 * open sides, a windscreen and one headlight. Faces +z, three wheels.
 */
export function makeAuto() {
  const g = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color: 0x1f7a3a, roughness: 0.5 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xf2c218, roughness: 0.8, side: THREE.DoubleSide });
  const black = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });

  // The tub you sit in, and the narrow nose in front of the driver.
  const tub = new THREE.Mesh(new RoundedBoxGeometry(1.35, 0.6, 1.9, 3, 0.15), green);
  tub.position.set(0, 0.6, -0.2);
  const nose = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.95, 0.55, 3, 0.18), green);
  nose.position.set(0, 0.75, 0.95);
  const headlight = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfffbe6, emissive: 0xfff1b0, emissiveIntensity: 1.2 }),
  );
  headlight.position.set(0, 0.95, 1.23);

  // The canvas hood: half a tube lying along the length, open at the sides.
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.75, 16, 1, true, -Math.PI / 2, Math.PI), yellow);
  hood.rotation.x = Math.PI / 2;
  hood.rotation.y = Math.PI / 2;
  hood.position.set(0, 1.35, -0.25);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.7, 0.05), black);
  back.position.set(0, 1.3, -1.12);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xa9c7d8, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
  );
  screen.position.set(0, 1.45, 0.62);
  screen.rotation.x = -0.25;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.2, 0.5), black);
  seat.position.set(0, 1.0, -0.75);

  const wheels = [wheel(0, 1.0, 0.24), wheel(-0.62, -0.75, 0.26), wheel(0.62, -0.75, 0.26)];
  g.add(tub, nose, headlight, hood, back, screen, seat, ...wheels);
  g.traverse((o) => (o.castShadow = true));
  return { group: g, wheels };
}

/** A white cow, facing +z. children[1] is the head, so it can nod. */
export function makeCow() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf1efe9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 1.8), white);
  body.position.y = 1.0;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.6), white);
  head.position.set(0, 1.3, 1.1);
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x6b4f3a });
  for (const hx of [-0.2, 0.2]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 6), hornMat);
    horn.position.set(hx, 0.35, -0.05);
    head.add(horn);
  }
  g.add(body, head);
  for (const [lx, lz] of [
    [-0.3, 0.7],
    [0.3, 0.7],
    [-0.3, -0.7],
    [0.3, -0.7],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.6, 0.18), white);
    leg.position.set(lx, 0.3, lz);
    g.add(leg);
  }
  g.traverse((o) => (o.castShadow = true));
  return g;
}
