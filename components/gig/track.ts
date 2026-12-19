// The pieces of the Delivery rush road: your scooter, ₹ coins, drop-off gates, road
// blocks, and the buildings that stream past on both sides. Only shapes here; the
// rules (speed, spawning, hits) live in gigScene.ts.

import * as THREE from "three";
import { makeTextSprite, windowedBox } from "../city/props";

export const LANE_X = [-2.2, 0, 2.2]; // three lanes, left to right
export const ROAD_WIDTH = 7.5;
export const SWIGGO = 0xf97316; // the delivery brand's orange

const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });

/**
 * You, on a delivery scooter, seen from behind: orange scooter, rider in a dark jacket,
 * orange helmet, and the square delivery bag on the back. Faces -z (the way you ride).
 */
export function makeScooter() {
  const g = new THREE.Group();
  const orange = mat(SWIGGO);
  const dark = mat(0x1f2937);
  const tyre = mat(0x111111, { roughness: 0.9 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 1.5), orange);
  body.position.set(0, 0.55, 0);
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.8, 0.25), orange);
  front.position.set(0, 0.85, -0.65);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), dark);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.28, -0.6);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mat(0xffffff, { emissive: 0xfff1b0, emissiveIntensity: 2 }));
  light.position.set(0, 1.05, -0.8);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.04), mat(0xff2020, { emissive: 0xff2020, emissiveIntensity: 2 }));
  tail.position.set(0, 0.7, 0.77);
  g.add(body, front, bar, light, tail);
  for (const z of [-0.6, 0.6]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 14), tyre);
    w.rotation.z = Math.PI / 2;
    w.position.set(0, 0.26, z);
    g.add(w);
  }

  // The rider.
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.6), mat(0x1e3a8a));
  legs.position.set(0, 0.85, 0.05);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.6, 0.3), dark);
  torso.position.set(0, 1.3, 0.05);
  torso.rotation.x = -0.25; // leaning forward
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), orange);
  helmet.position.set(0, 1.75, -0.05);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.05), mat(0x111827));
  visor.position.set(0, 1.74, -0.24);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.55), dark);
    arm.position.set(side * 0.27, 1.32, -0.3);
    arm.rotation.x = 0.35;
    g.add(arm);
  }

  // The delivery bag, with the brand on the back so you see it all ride long.
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.55, 0.5), [orange, orange, orange, orange, labelFace(), orange]);
  bag.position.set(0, 1.45, 0.55);
  g.add(legs, torso, helmet, visor, bag);
  g.traverse((o) => (o.castShadow = true));
  return g;
}

/** The back of the delivery bag: "Swiggo" in white on orange. */
function labelFace() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 112;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f97316";
  ctx.fillRect(0, 0, 128, 112);
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 30px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Swiggo", 64, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t });
}

/** A gold ₹ coin standing on its edge (it spins in the scene). */
const coinGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.08, 20);
coinGeo.rotateX(Math.PI / 2);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.3, emissive: 0xb45309, emissiveIntensity: 0.6 });
export function makeCoin() {
  const coin = new THREE.Mesh(coinGeo, coinMat);
  coin.position.y = 0.9;
  const g = new THREE.Group();
  g.add(coin);
  return g;
}

/** The coin magnet power-up: a red horseshoe magnet with silver tips, floating and glowing. */
export function makeMagnet() {
  const g = new THREE.Group();
  const red = mat(0xdc2626, { emissive: 0xdc2626, emissiveIntensity: 0.8 });
  const silver = mat(0xe5e7eb, { metalness: 0.8, roughness: 0.2 });
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.12, 10, 20, Math.PI), red);
  for (const x of [-0.35, 0.35]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 10), red);
    leg.position.set(x, -0.15, 0);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.14, 10), silver);
    tip.position.set(x, -0.37, 0);
    g.add(leg, tip);
  }
  g.add(arc);
  const spin = new THREE.Group(); // the scene spins this; the magnet floats at chest height
  g.position.y = 1.2;
  spin.add(g);
  return spin;
}

/** A drop-off point: a glowing orange arch over one lane with a "Drop" sign. */
export function makeGate() {
  const g = new THREE.Group();
  const glow = mat(SWIGGO, { emissive: SWIGGO, emissiveIntensity: 1.5 });
  for (const x of [-0.95, 0.95]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.6, 0.15), glow);
    post.position.set(x, 1.3, 0);
    g.add(post);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.2, 0.15), glow);
  top.position.y = 2.6;
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 2.4),
    new THREE.MeshBasicMaterial({ color: SWIGGO, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.03;
  const sign = makeTextSprite("Drop here", "#f97316", 0.55);
  sign.position.y = 3.2;
  g.add(top, pad, sign);
  return g;
}

/** Orange-and-white road barrier. You can't jump it: change lanes. */
export function makeBarrier() {
  const g = new THREE.Group();
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 16;
  const ctx = c.getContext("2d")!;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? "#ffffff" : "#ea580c";
    ctx.fillRect(i * 8, 0, 8, 16);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.35, 0.1), new THREE.MeshStandardMaterial({ map: t }));
  board.position.y = 0.95;
  const board2 = board.clone();
  board2.position.y = 0.45;
  const legMat = mat(0x374151);
  for (const x of [-0.85, 0.85]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.5), legMat);
    leg.position.set(x, 0.57, 0);
    g.add(leg);
  }
  g.add(board, board2);
  g.traverse((o) => (o.castShadow = true));
  return g;
}

/** A speed breaker across the whole road, painted yellow and black: jump it. */
export function makeBreaker() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 8;
  const ctx = c.getContext("2d")!;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 ? "#111111" : "#facc15";
    ctx.fillRect(i * 8, 0, 8, 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  // A cylinder lying across the road, mostly sunk into it, so only a low hump shows.
  const hump = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, ROAD_WIDTH - 0.6, 14), new THREE.MeshStandardMaterial({ map: t }));
  hump.rotation.z = Math.PI / 2;
  hump.position.y = -0.2;
  const g = new THREE.Group();
  g.add(hump);
  return g;
}

/** A pothole full of rainwater: jump it, or lose time. */
export function makePothole() {
  const g = new THREE.Group();
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.85, 16), new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.2, metalness: 0.4 }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = 0.02;
  hole.scale.set(1, 1.3, 1);
  g.add(hole);
  return g;
}

// ---------- Buildings beside the road ----------

const WALLS = [0xc9b79c, 0xb07a5a, 0x8aa0a8, 0xd8cfc0, 0x9c8f7c, 0x7d6b5d, 0xc4a484, 0x6f7d8c];
const SHOPS = ["Medical", "Chai", "ShopKart", "Bharosa ATM", "Xerox", "Kirana", "Mobile repair", "Biryani"];

/**
 * One building for the roadside: a block of flats or shops with windows, a black water
 * tank on the roof (every Indian skyline has them), sometimes a lit shop sign.
 * `side` = -1 left of the road, +1 right. The rng keeps it the same for the same seed.
 */
export function makeRoadsideBuilding(rng: () => number, side: number) {
  const g = new THREE.Group();
  const width = 6 + rng() * 5;
  const depth = 6 + rng() * 3;
  const height = 5 + Math.floor(rng() * 5) * 3;
  const box = windowedBox(width, height, depth, WALLS[Math.floor(rng() * WALLS.length)], false);
  box.position.y = height / 2;
  g.add(box);
  // Glowing windows: the ride happens in the evening rush.
  for (const m of box.material as THREE.MeshStandardMaterial[]) if (m.emissiveMap) m.emissiveIntensity = 0.7;

  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.1, 12), mat(0x111111));
  tank.position.set((rng() - 0.5) * (width - 2), height + 0.55, (rng() - 0.5) * (depth - 2));
  g.add(tank);

  if (rng() < 0.6) {
    const label = SHOPS[Math.floor(rng() * SHOPS.length)];
    const sign = makeTextSprite(label, ["#fbbf24", "#22d3ee", "#f472b6", "#bef264"][Math.floor(rng() * 4)], 0.7);
    sign.position.set(0, 3.2, -(depth / 2 + 0.3)); // local -z faces the road on both sides
    g.add(sign);
  }
  g.position.x = side * (ROAD_WIDTH / 2 + 2.5 + depth / 2);
  g.rotation.y = side * (Math.PI / 2); // windows face the road
  return { group: g, length: width };
}
