// The still parts of the city: ground, roads, pavements, buildings, trees, lamps,
// benches, a skyline in the distance, and the helpers that draw labels.
// Nothing here moves or knows about the game; cityScene.ts puts it all together.

import * as THREE from "three";
import { BUS_STOP, CHAI_STALL, CITY_HALF, PAVEMENT, ROAD_HALF, type Place } from "@/lib/city/world";
import { makeProp, type PropName } from "./models";
import { FURNITURE, ROADS, STREET_HALF, onStreet } from "@/lib/city/layout";
import { seededRng } from "@/lib/engine/rng";

export { ROAD_HALF, PAVEMENT } from "@/lib/city/world";

/**
 * Real ground textures (ambientCG, CC0), shrunk to 512 px WebP. Each one loads once; every
 * surface then gets its own copy with a repeat that matches its size, so one texture tile
 * always covers the same patch of ground (`metres` per tile) on big and small strips alike.
 */
const loader = new THREE.TextureLoader();
function tileOn(material: THREE.MeshStandardMaterial, url: string, width: number, depth: number, metres: number) {
  loader.load(url, (base) => {
    const t = base.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(width / metres, depth / metres);
    t.anisotropy = 4; // keeps the road sharp when seen at a low angle
    t.needsUpdate = true;
    material.map = t;
    material.color.set(material.userData.tint ?? 0xffffff);
    material.needsUpdate = true;
  });
}

/** Grass, two crossing roads, pavements, lane marks, zebra crossings and the hedge. */
export function buildGround(scene: THREE.Scene) {
  // Grass reaches far beyond the city so the camera never sees the end of the world.
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x6d8257, userData: { tint: 0xb9c2a4 } });
  tileOn(grassMat, "/textures/grass.webp", 400, 400, 3);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);

  // Every road in the layout gets pavements, asphalt and lane marks.
  const strip = (w: number, d: number, x: number, z: number, color: number, y: number, texture?: string) => {
    const material = new THREE.MeshStandardMaterial({ color, userData: { tint: 0xd4d4d4 } });
    if (texture) tileOn(material, texture, w, d, texture.includes("paving") ? 2 : 4);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, y, z);
    s.receiveShadow = true;
    scene.add(s);
  };
  const paveW = ROAD_HALF * 2 + PAVEMENT * 2;
  ROADS.forEach((r, k) => {
    const len = r.to - r.from;
    const mid = (r.from + r.to) / 2;
    const [x, z] = r.axis === "x" ? [mid, r.at] : [r.at, mid];
    const size = (n: number): [number, number] => (r.axis === "x" ? [len, n] : [n, len]);
    const lift = k * 0.0004; // each road a hair higher, so crossings don't flicker
    strip(...size(paveW), x, z, 0x9d978c, 0.005 + lift, "/textures/paving.webp");
    strip(...size(ROAD_HALF * 2), x, z, 0x3a3d44, 0.01 + lift, "/textures/asphalt.webp");
    // Centre-line dashes, left out where another road crosses.
    for (let s = r.from + 2; s < r.to; s += 4) {
      if (ROADS.some((o) => o !== r && o.axis !== r.axis && Math.abs(s - o.at) < STREET_HALF + 1 && r.at >= o.from && r.at <= o.to)) continue;
      if (r.axis === "x") strip(1.6, 0.18, s, r.at, 0xf5f5f4, 0.02);
      else strip(0.18, 1.6, r.at, s, 0xf5f5f4, 0.02);
    }
  });
  // Zebra crossings on all four sides of the junction.
  for (let k = -2; k <= 2; k++) {
    for (const side of [-1, 1]) {
      if (side > 0) strip(0.5, 2, k * 0.9, side * 4, 0xf5f5f4, 0.02);
      strip(2, 0.5, side * 4, k * 0.9, 0xf5f5f4, 0.02);
    }
  }

  // A low hedge around the edge shows where you can walk, with gaps where the roads leave town.
  const hedge = new THREE.MeshStandardMaterial({ color: 0x4d8a3f });
  const edge = CITY_HALF + 1;
  for (const s of [-1, 1]) {
    for (const along of ["x", "z"] as const) {
      // Where roads cross this side of town (roads running the other way that reach it).
      const gaps = ROADS.filter((r) => r.axis !== along && (s > 0 ? r.to > edge : r.from < -edge)).map((r) => r.at);
      const cuts = [-edge, ...gaps.flatMap((g) => [g - STREET_HALF, g + STREET_HALF]).sort((a, b) => a - b), edge];
      for (let k = 0; k < cuts.length; k += 2) {
        const a = cuts[k];
        const b = cuts[k + 1];
        if (b - a < 0.5) continue;
        const h = new THREE.Mesh(new THREE.BoxGeometry(along === "x" ? b - a : 1, 1, along === "x" ? 1 : b - a), hedge);
        h.position.set(along === "x" ? (a + b) / 2 : s * edge, 0.5, along === "x" ? s * edge : (a + b) / 2);
        h.receiveShadow = true;
        scene.add(h);
      }
    }
  }
}

/**
 * One building: walls with windows, a roof, a door, a sign, and a few touches per place.
 * Returns the main box, so the camera can avoid passing through it.
 */
export function buildPlace(scene: THREE.Scene, p: Place) {
  const box = windowedBox(p.width, p.height, p.depth, p.color);
  box.position.set(p.x, p.height / 2, p.z);
  scene.add(box);

  // Which wall faces the door: the door spot is just outside it.
  const dx = Math.abs(p.door.x - p.x) > p.width / 2 ? Math.sign(p.door.x - p.x) : 0;
  const dz = dx === 0 ? Math.sign(p.door.z - p.z) : 0;
  const wallX = p.x + dx * (p.width / 2 + 0.02);
  const wallZ = p.z + dz * (p.depth / 2 + 0.02);
  const facing = Math.atan2(dx, dz); // rotation that turns a flat panel to face out of that wall

  // Door: a dark panel on the wall.
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.2), new THREE.MeshStandardMaterial({ color: 0x3b2f2a }));
  door.position.set(wallX + (dx ? 0 : p.door.x - p.x), 1.1, wallZ + (dz ? 0 : p.door.z - p.z));
  door.rotation.y = facing;
  scene.add(door);

  // Shops get a striped awning over the door.
  if (p.id === "cafe" || p.id === "mall" || p.id === "bank") {
    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 1.2), new THREE.MeshStandardMaterial({ map: stripes(p.id === "bank" ? "#1d4ed8" : "#dc2626") }));
    awning.position.set(wallX + dx * 0.6, 2.6, wallZ + dz * 0.6);
    awning.rotation.y = facing;
    awning.rotation.x = dz ? dz * 0.25 : 0;
    awning.rotation.z = dx ? -dx * 0.25 : 0;
    awning.castShadow = true;
    scene.add(awning);
  }

  // Black water tanks on the roof, as on most Indian homes and offices.
  if (p.id === "home" || p.id === "office") {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.1, 12), new THREE.MeshStandardMaterial({ color: 0x18181b }));
    tank.position.set(p.x - p.width / 4, p.height + 0.55, p.z - p.depth / 4);
    tank.castShadow = true;
    scene.add(tank);
  }

  const sign = makeTextSprite(p.label, "", 0.9);
  sign.position.set(wallX + dx * 0.3, Math.min(p.height + 1.2, 5.5), wallZ + dz * 0.3);
  scene.add(sign);
  return box;
}

/**
 * Trees, street lamps and benches along the pavements, at fixed spots.
 * Returns the lamp-bulb material (so the lamps can glow brighter in the evening) and the
 * lamps and trees, which turn see-through when they stand between the camera and you.
 */
export function buildStreet(scene: THREE.Scene) {
  const trunk = new THREE.MeshStandardMaterial({ color: 0x8b5a2b });
  const leaves = new THREE.MeshStandardMaterial({ color: 0x3f8f4a });
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.22, 1.2, 6);
  const leafGeo = new THREE.ConeGeometry(1, 2.2, 7);
  const pole = new THREE.MeshStandardMaterial({ color: 0x374151 });
  const bulb = new THREE.MeshStandardMaterial({ color: 0xfff7cc, emissive: 0xffe68a, emissiveIntensity: 0.8 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x9a6b3f });
  const occluders: THREE.Object3D[] = [];
  {
    for (const { x, z, kind: what, n, rot } of FURNITURE) {
      if (what === "lamp") {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4, 6), pole);
        post.position.set(x, 2, z);
        const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bulb);
        light.position.set(x, 4.1, z);
        post.castShadow = true;
        const lamp = new THREE.Group(); // post and bulb fade together when they block the view
        lamp.add(post, light);
        scene.add(lamp);
        occluders.push(lamp);
      } else if (what === "bench") {
        const bench = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.5), wood);
        seat.position.y = 0.45;
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.08), wood);
        back.position.set(0, 0.75, -0.22);
        for (const lx of [-0.7, 0.7]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.4), pole);
          leg.position.set(lx, 0.22, 0);
          bench.add(leg);
        }
        bench.add(seat, back);
        bench.position.set(x, 0, z);
        bench.rotation.y = rot;
        bench.traverse((o) => (o.castShadow = true));
        scene.add(bench);
      } else {
        // A simple cone tree stands in until the real tree model has loaded.
        const tree = new THREE.Group();
        tree.position.set(x, 0, z);
        const tr = new THREE.Mesh(trunkGeo, trunk);
        tr.position.y = 0.6;
        const lf = new THREE.Mesh(leafGeo, leaves);
        lf.position.y = 2.2;
        tr.castShadow = lf.castShadow = true;
        tree.add(tr, lf);
        scene.add(tree);
        occluders.push(tree);
        const k = n; // this tree's number (n keeps counting while the model loads)
        const model = TREES[k % TREES.length];
        makeProp(model, model === "tree_acacia" ? 4.2 : 5 + (k % 3) * 0.6, "height")
          .then(({ holder }) => {
            holder.rotation.y = k * 1.7; // each tree turned differently, so they don't look copied
            tr.visible = lf.visible = false;
            tree.add(holder);
          })
          .catch(() => {});
      }
    }
  }
  return { bulb, occluders };
}

const TREES: PropName[] = ["tree_a", "tree_acacia", "tree_b", "tree_c"];

/** A bus shelter (where the scam stranger waits) and Raju's chai cart. */
export function buildStops(scene: THREE.Scene) {
  const metal = new THREE.MeshStandardMaterial({ color: 0x475569 });
  const shelter = new THREE.Group();
  for (const x of [-1.4, 1.4]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), metal);
    post.position.set(x, 1.2, -0.6);
    shelter.add(post);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.6), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
  roof.position.set(0, 2.45, -0.2);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.45), metal);
  seat.position.set(0, 0.5, -0.5);
  const sign = makeTextSprite("Bus stop", "#ef4444", 0.55);
  sign.position.set(0, 3, -0.2);
  shelter.add(roof, seat, sign);
  shelter.position.set(BUS_STOP.x, 0, BUS_STOP.z + 1.6);
  shelter.rotation.y = Math.PI; // open side faces the road
  shelter.traverse((o) => (o.castShadow = true));
  scene.add(shelter);

  const cart = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.9), new THREE.MeshStandardMaterial({ color: 0x1d4ed8 }));
  body.position.y = 0.75;
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 1.2), new THREE.MeshStandardMaterial({ map: stripes("#f97316") }));
  top.position.y = 2.1;
  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.35, 12), new THREE.MeshStandardMaterial({ color: 0xc0c0c0, metalness: 0.8, roughness: 0.3 }));
  kettle.position.set(0.4, 1.38, 0);
  cart.add(body, top, kettle);
  for (const x of [-0.85, 0.85]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6), metal);
    pole.position.set(x, 1.4, 0.5);
    cart.add(pole);
  }
  cart.position.set(CHAI_STALL.x, 0, CHAI_STALL.z + 1.4);
  cart.traverse((o) => (o.castShadow = true));
  scene.add(cart);
}

/** A ring of plain buildings outside the hedge, so the city feels like part of a bigger one. */
export function buildSkyline(scene: THREE.Scene) {
  const rng = seededRng(2026); // fixed seed: the skyline looks the same every visit
  const colors = [0x8f8a80, 0x6f7883, 0xa49480, 0x5f6470, 0x7c8270];
  const ring = CITY_HALF + 7;
  for (let i = -ring; i <= ring; i += 6) {
    for (const [x, z] of [
      [i, -ring],
      [i, ring],
      [-ring, i],
      [ring, i],
    ]) {
      if (onStreet(x, z, 3)) continue; // leave the roads open
      const h = 6 + rng() * 14;
      const b = windowedBox(5, h, 5, colors[Math.floor(rng() * colors.length)], false);
      b.position.set(x, h / 2, z);
      scene.add(b);
    }
  }
}

/** Every wall material, so the scene can switch the windows on as it gets dark. */
export const windowGlow: THREE.MeshStandardMaterial[] = [];

/** A box building with windows on its walls. */
export function windowedBox(width: number, height: number, depth: number, color: number, shadows = true) {
  const front = windowTexture();
  const glowFront = windowTexture(true);
  glowFront.repeat.copy(front.repeat);
  front.repeat.set(Math.max(1, Math.round(width / 2)), Math.max(1, Math.round(height / 3)));
  const side = front.clone();
  side.repeat.set(Math.max(1, Math.round(depth / 2)), front.repeat.y);
  const glowSide = glowFront.clone();
  glowSide.repeat.copy(side.repeat);
  // emissiveMap = the lit windows; their brightness follows the evening (see windowGlow).
  const wall = new THREE.MeshStandardMaterial({ color, map: front, emissive: 0xffc27a, emissiveMap: glowFront, emissiveIntensity: 0 });
  const wallSide = new THREE.MeshStandardMaterial({ color, map: side, emissive: 0xffc27a, emissiveMap: glowSide, emissiveIntensity: 0 });
  windowGlow.push(wall, wallSide);
  const roof = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.7) });
  // Box faces in order: +x, -x, +y (roof), -y, +z, -z.
  const box = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), [wallSide, wallSide, roof, roof, wall, wall]);
  box.castShadow = box.receiveShadow = shadows;
  return box;
}

/** A label that always faces the camera, drawn on a small canvas. */
/**
 * A floating label in the game's dark style: a dark glass pill with white text and, if
 * `accent` is given, a coloured dot in front (amber = a person, lime = home, blue = info).
 * Drawn at double resolution so it stays sharp on phone screens.
 */
export function makeTextSprite(text: string, accent = "", height = 0.8) {
  const H = 112; // canvas height in pixels
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  const font = "700 60px system-ui, sans-serif";
  ctx.font = font;
  const dot = accent ? 44 : 0; // room for the dot
  const w = Math.ceil(ctx.measureText(text).width) + 72 + dot;
  c.width = w;
  c.height = H;
  ctx.font = font;
  ctx.fillStyle = "rgba(10, 10, 11, 0.8)";
  ctx.beginPath();
  ctx.roundRect(0, 0, w, H, H / 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
  ctx.lineWidth = 3;
  ctx.stroke();
  if (accent) {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(36 + 12, H / 2, 14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#f5f5f4";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 36 + dot, H / 2 + 3);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  // A sign right in front of the camera would fill the whole screen (it draws over
  // everything), so it fades out when the camera is closer than about 4 m.
  const at = new THREE.Vector3();
  sprite.onBeforeRender = (_r, _s, camera) => {
    const d = camera.position.distanceTo(sprite.getWorldPosition(at));
    sprite.material.opacity = Math.min(1, Math.max(0, (d - 2.5) / 2));
  };
  sprite.renderOrder = 10; // always drawn on top, so labels are never hidden by buildings
  sprite.scale.set((w / H) * height, height, 1);
  return sprite;
}

/** A tiling window pattern: light wall with darker glass squares. */
/** One window on a wall tile. glow = only the glass, for the lit-up windows at night. */
function windowTexture(glow = false) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = glow ? "#000000" : "#dcdcdc"; // the wall (its colour comes from the material)
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = glow ? "#ffffff" : "#2a2f38"; // the glass
  ctx.fillRect(14, 16, 36, 30);
  if (!glow) {
    ctx.fillStyle = "#59626f"; // a lighter pane, like a reflection
    ctx.fillRect(14, 16, 12, 30);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Awning stripes: white and one colour. */
function stripes(color: string) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 8;
  const ctx = c.getContext("2d")!;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? "#ffffff" : color;
    ctx.fillRect(i * 8, 0, 8, 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Frees the GPU memory of everything under an object. */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      (mat as THREE.MeshStandardMaterial).map?.dispose();
      mat.dispose();
    }
  });
}
