// The ordinary buildings that fill the bigger city (from lib/city/layout.ts), and the park.
// Each kind gets the details that make an Indian street read as one:
//   flats  — balconies on every floor, a black water tank and a dish on the roof
//   shops  — a rolling shutter, a striped awning and a lit name board
//   office — blue glass and a rooftop antenna
// Returns the boxes, so the camera won't pass through them.

import * as THREE from "three";
import { DECOR, PARK, PARK_BENCHES, PARK_TREES, type Decor } from "@/lib/city/layout";
import { makeTextSprite, windowedBox } from "./props";
import { makeProp } from "./models";

const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
const dark = mat(0x18181b);
const rail = mat(0x2a2a2e, { metalness: 0.4 });
const slab = mat(0xd6d3cc);
const shutterTex = stripedTexture(["#7b7f86", "#61656c"], 4, true);
const shutter = new THREE.MeshStandardMaterial({ map: shutterTex, metalness: 0.5, roughness: 0.5 });
const AWNINGS = ["#dc2626", "#0f766e", "#1d4ed8", "#ca8a04", "#7c3aed"].map((c) => new THREE.MeshStandardMaterial({ map: stripedTexture([c, "#f5f5f4"], 8, false) }));
const SIGN_ACCENTS = ["#fbbf24", "#22d3ee", "#f472b6", "#bef264", "#fb923c"];

export function buildDecor(scene: THREE.Scene) {
  const boxes: THREE.Object3D[] = [];
  DECOR.forEach((d, i) => {
    const color = d.kind === "office" ? 0x4b6a86 : d.color;
    const box = windowedBox(d.width, d.height, d.depth, color);
    box.position.set(d.x, d.height / 2, d.z);
    if (d.kind === "office") for (const m of box.material as THREE.MeshStandardMaterial[]) m.metalness = 0.35;
    scene.add(box);
    boxes.push(box);

    const g = new THREE.Group(); // everything stuck on the front: built facing +z, then turned
    g.position.set(d.x, 0, d.z);
    g.rotation.y = Math.atan2(d.face.x, d.face.z);
    const front = d.face.x !== 0 ? d.width / 2 : d.depth / 2; // distance from centre to the front wall
    const span = d.face.x !== 0 ? d.depth : d.width; // width of the front wall
    if (d.kind === "flats") addBalconies(g, front, span, d.height);
    if (d.kind === "shop") addShopFront(g, front, span, d, i);
    scene.add(g);

    addRoof(scene, d, i);
  });
  return boxes;
}

/** A balcony slab with a railing on each floor above the ground, across most of the front. */
function addBalconies(g: THREE.Group, front: number, span: number, height: number) {
  const w = Math.min(span - 1, 4);
  for (let y = 3; y < height - 1; y += 3) {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.15, 0.9), slab);
    floor.position.set(0, y, front + 0.45);
    const railing = new THREE.Mesh(new THREE.BoxGeometry(w, 0.8, 0.05), rail);
    railing.position.set(0, y + 0.45, front + 0.88);
    floor.castShadow = railing.castShadow = true;
    g.add(floor, railing);
  }
}

/** A rolling shutter, an awning over it, and the shop's name on a board. */
function addShopFront(g: THREE.Group, front: number, span: number, d: Decor, i: number) {
  const w = Math.min(span - 1, 4.5);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.6), shutter);
  sh.position.set(0, 1.3, front + 0.02);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.1, 1.3), AWNINGS[i % AWNINGS.length]);
  awning.position.set(0, 2.9, front + 0.6);
  awning.rotation.x = 0.22;
  awning.castShadow = true;
  g.add(sh, awning);
  if (d.sign) {
    const sign = makeTextSprite(d.sign, SIGN_ACCENTS[i % SIGN_ACCENTS.length], 0.6);
    sign.position.set(0, 3.7, front + 0.3);
    g.add(sign);
  }
}

/** Roof clutter: water tanks on flats and shops, a dish now and then, an antenna on offices. */
function addRoof(scene: THREE.Scene, d: Decor, i: number) {
  const top = d.height;
  if (d.kind === "office") {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 6), rail);
    mast.position.set(d.x + d.width / 4, top + 1.5, d.z);
    const blink = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), mat(0xff3030, { emissive: 0xff2020, emissiveIntensity: 2 }));
    blink.position.set(d.x + d.width / 4, top + 3.05, d.z);
    scene.add(mast, blink);
    return;
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.1, 12), dark);
  tank.position.set(d.x - d.width / 4, top + 0.55, d.z - d.depth / 4);
  tank.castShadow = true;
  scene.add(tank);
  if (i % 3 === 0) {
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.5), mat(0xe5e5e5, { side: THREE.DoubleSide }));
    dish.position.set(d.x + d.width / 4, top + 0.5, d.z + d.depth / 4);
    dish.rotation.x = -0.9;
    scene.add(dish);
  }
}

/** The park: a lawn with a paved cross path, a fountain in the middle, benches and trees. */
export function buildPark(scene: THREE.Scene) {
  const occluders: THREE.Object3D[] = [];
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(PARK.width, PARK.depth), mat(0x5f8f45));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(PARK.x, 0.015, PARK.z);
  lawn.receiveShadow = true;
  scene.add(lawn);
  for (const [w, dd] of [
    [PARK.width, 1.4],
    [1.4, PARK.depth],
  ]) {
    const path = new THREE.Mesh(new THREE.PlaneGeometry(w, dd), mat(0xc8bfae));
    path.rotation.x = -Math.PI / 2;
    path.position.set(PARK.x, 0.02, PARK.z);
    path.receiveShadow = true;
    scene.add(path);
  }

  // Fountain: a stone ring with water in it.
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.5, 24), mat(0xbdb6a8));
  basin.position.set(PARK.x, 0.25, PARK.z);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.3, 24), mat(0x4aa3c7, { roughness: 0.1, metalness: 0.3 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(PARK.x, 0.48, PARK.z);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 1.2, 10), mat(0xbdb6a8));
  spout.position.set(PARK.x, 0.8, PARK.z);
  basin.castShadow = true;
  scene.add(basin, water, spout);

  // Benches facing the fountain, and trees in the four corners of the lawn.
  const wood = mat(0x8b5a2b);
  for (const { x: bx, z: bz, rot } of PARK_BENCHES) {
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.5), wood);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.08), wood);
    back.position.set(0, 0.75, -0.22);
    bench.add(seat, back);
    bench.position.set(bx, 0, bz);
    bench.rotation.y = rot;
    bench.traverse((o) => (o.castShadow = true));
    scene.add(bench);
  }
  PARK_TREES.forEach(({ x, z }, k) => {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    scene.add(tree);
    occluders.push(tree);
    makeProp(k % 2 ? "tree_acacia" : "tree_b", k % 2 ? 4.4 : 5.4, "height")
      .then(({ holder }) => {
        holder.rotation.y = k * 2.1;
        tree.add(holder);
      })
      .catch(() => {});
  });
  const sign = makeTextSprite("Shanti Park", "#bef264", 0.6);
  sign.position.set(PARK.x, 2.4, PARK.z - PARK.depth / 2);
  scene.add(sign);
  return occluders;
}

/** A small repeating stripe texture (shutters run across, awnings run down). */
function stripedTexture(colors: string[], stripes: number, horizontal: boolean) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const size = 64 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = colors[i % colors.length];
    if (horizontal) ctx.fillRect(0, i * size, 64, size);
    else ctx.fillRect(i * size, 0, size, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
