// Things that move on their own: cars and autos on the roads, people on the pavements,
// and one cow taking its time. Pure decoration: none of it touches the game's numbers.
//
// Traffic runs on every road and keeps LEFT, as in India.
// A vehicle slows to a stop if you stand in front of it, queues behind the vehicle ahead,
// and gives way at crossings: east–west roads have right of way, north–south traffic waits.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RING } from "@/lib/city/world";
import { ROADS } from "@/lib/city/layout";
import type { Rect } from "@/lib/city/move";
import { makePerson, type Person } from "./people";
import { makeProp, type ModelName, type PropName } from "./models";
import { PAVEMENT, ROAD_HALF } from "./props";

/** One lane: along x or z, at a fixed cross position (offset), driven from..to in direction dir. */
type Lane = { axis: "x" | "z"; dir: 1 | -1; offset: number; speed: number; from: number; to: number; junctions: { x: number; z: number }[] };

/** Where two roads cross (both roads reach the crossing point). */
const JUNCTIONS = ROADS.filter((r) => r.axis === "x").flatMap((h) =>
  ROADS.filter((v) => v.axis === "z" && h.at >= v.from && h.at <= v.to && v.at >= h.from && v.at <= h.to).map((v) => ({ x: v.at, z: h.at })),
);
const BOX = 3.2; // half-size of a crossing box (the road is 2.5 m each side of its centre)
const CAR_HALF = 1.9;
// Facing +x, your left hand points to -z; facing +z, it points to +x. Keep left = drive there.
// Every road gets two lanes, one each way.
const LANES: Lane[] = ROADS.flatMap((r, i) => {
  const junctions = JUNCTIONS.filter((j) => (r.axis === "x" ? j.z === r.at : j.x === r.at));
  return [
    { axis: r.axis, dir: 1 as const, offset: r.at + (r.axis === "x" ? -1.2 : 1.2), speed: 6 - (i % 2), from: r.from, to: r.to, junctions },
    { axis: r.axis, dir: -1 as const, offset: r.at + (r.axis === "x" ? 1.2 : -1.2), speed: 5 + (i % 2), from: r.from, to: r.to, junctions },
  ];
});

type Vehicle = { lane: Lane; s: number; speed: number; cruise: number; isAuto: boolean; phase: number; group: THREE.Group; wheels: THREE.Object3D[] };
const EDGE = 3; // metres over which a vehicle grows in at the start of its road and shrinks out at the end (no popping)
type Walker = { person: Person; axis: "x" | "z"; offset: number; from: number; to: number; s: number; dir: 1 | -1; speed: number; phase: number };

export function createTraffic(scene: THREE.Scene) {
  // ---- Vehicles: three per lane, spread along the loop; every third one is an auto ----
  const vehicles: Vehicle[] = [];
  const carColors = [0xef4444, 0xf8fafc, 0x2563eb, 0x0f172a, 0x9ca3af];
  const carModels: PropName[] = ["car_hatchback", "car_taxi_q", "car_taxi_kay"];
  let n = 0;
  for (const lane of LANES) {
    const len = lane.to - lane.from;
    const count = Math.max(3, Math.round(len / 32)); // about one vehicle every 32 m
    for (const start of Array.from({ length: count }, (_, i) => lane.from + ((i + 0.1) / count) * len)) {
      const isAuto = n % 3 === 1;
      const { group, wheels } = isAuto ? makeAuto() : makeCar(carColors[n % carColors.length]);
      // Cars: the box car shows until the real model loads, then the model replaces it.
      if (!isAuto) swapIn(group, carModels[n % carModels.length], 3.8);
      group.rotation.y = lane.axis === "x" ? (lane.dir * Math.PI) / 2 : lane.dir === 1 ? 0 : Math.PI;
      scene.add(group);
      // Each driver cruises a little faster or slower, so traffic doesn't move in lockstep.
      const cruise = lane.speed * (isAuto ? 0.75 : 0.9 + ((n * 37) % 5) * 0.05);
      vehicles.push({ lane, s: start + (n % 5), speed: cruise, cruise, isAuto, phase: n * 1.7, group, wheels });
      n++;
    }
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

  /** Where a vehicle is in the world: s runs from..to; dir -1 drives it the other way. */
  const place = (v: Vehicle) => {
    const along = v.lane.dir === 1 ? v.s : v.lane.from + v.lane.to - v.s;
    return v.lane.axis === "x" ? { x: along, z: v.lane.offset } : { x: v.lane.offset, z: along };
  };

  /** Should this vehicle wait before the crossing ahead of it? */
  const mustWait = (v: Vehicle, pos: { x: number; z: number }, all: { v: Vehicle; p: { x: number; z: number } }[]) => {
    const a = v.lane.axis === "x" ? pos.x : pos.z;
    for (const j of v.lane.junctions) {
      const ja = v.lane.axis === "x" ? j.x : j.z;
      const gap = (ja - a) * v.lane.dir - BOX - CAR_HALF; // metres until the front reaches the box
      if (gap < 0 || gap > 2.5) continue; // not right at this crossing's edge
      const inBox = (p: { x: number; z: number }, extra: number) => Math.abs(p.x - j.x) < BOX + extra && Math.abs(p.z - j.z) < BOX + extra;
      for (const o of all) {
        if (o.v.lane.axis === v.lane.axis) continue;
        if (inBox(o.p, CAR_HALF)) return true; // someone is crossing right now
        if (v.lane.axis === "z" && inBox(o.p, CAR_HALF + 2.5)) return true; // side roads give way to the main road
      }
    }
    return false;
  };

  const update = (dt: number, time: number, player: { x: number; z: number }, animate: boolean) => {
    const all = vehicles.map((v) => ({ v, p: place(v) }));
    for (const { v, p: pos } of all) {
      // How far ahead the player is, along this lane (and whether they're in it).
      const along = v.lane.axis === "x" ? (player.x - pos.x) * v.lane.dir : (player.z - pos.z) * v.lane.dir;
      const across = v.lane.axis === "x" ? player.z - v.lane.offset : player.x - v.lane.offset;
      const playerAhead = along > 0 && along < 4.5 && Math.abs(across) < 1.6;
      // Queue behind the vehicle in front, in the same lane.
      const queued = all.some(({ v: o, p }) => {
        if (o === v || o.lane !== v.lane) return false;
        const gap = (v.lane.axis === "x" ? p.x - pos.x : p.z - pos.z) * v.lane.dir;
        return gap > 0 && gap < CAR_HALF * 2 + 2;
      });
      const target = playerAhead || queued || mustWait(v, pos, all) ? 0 : v.cruise;
      // Pull away gently, brake a bit faster: real drivers do both, and it reads as weight.
      const rate = target < v.speed ? 3.5 : 1.4;
      v.speed += (target - v.speed) * Math.min(1, dt * rate);
      v.s += v.speed * dt;
      if (v.s > v.lane.to) v.s = v.lane.from;
      const p = place(v);
      // Grow in at the start of the road and shrink out at the end, instead of popping.
      const edge = Math.min(1, (v.s - v.lane.from) / EDGE, (v.lane.to - v.s) / EDGE);
      v.group.scale.setScalar(Math.max(0.001, edge * edge * (3 - 2 * edge)));
      // Autos bounce and sway on their three wheels; cars ride smoother. Only while moving.
      const moving = Math.min(1, v.speed / 3);
      v.phase += dt * (v.isAuto ? 14 : 9) * moving;
      const bob = animate ? Math.sin(v.phase) * (v.isAuto ? 0.035 : 0.012) * moving : 0;
      v.group.position.set(p.x, bob, p.z);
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
    const out: Rect[] = vehicles.map((v) => {
      const p = place(v);
      return v.lane.axis === "x" ? { x: p.x, z: p.z, width: CAR_HALF * 2, depth: 1.8 } : { x: p.x, z: p.z, width: 1.8, depth: CAR_HALF * 2 };
    });
    out.push({ x: cow.position.x, z: cow.position.z, width: 2.1, depth: 0.9 }); // the cow walks along x
    return out;
  };

  return { update, solids };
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
