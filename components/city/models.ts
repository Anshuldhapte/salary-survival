// Loads the 3D models (people, cars, the cow, trees; all free licences, see CREDITS.md).
// People: Quaternius "Ultimate Modular" packs.
// Each model file is loaded once and cached; every person in the city is a clone of it,
// with its own skeleton, so they can all walk and wave at different times.
// Files live in public/models and were slimmed to 5 animations and meshopt-compressed.

import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";

export const MODELS = [
  "man_casual",
  "man_hoodie",
  "man_business",
  "man_worker",
  "man_beach",
  "woman_casual",
  "woman_casual2",
  "woman_punk",
  "woman_suit",
] as const;
export type ModelName = (typeof MODELS)[number];

/** How tall people are in the city, in metres. */
const HEIGHT = 1.75;

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** How fast a clip carries the body, in metres a second at HEIGHT (its "natural" pace). */
export type Gait = { walk: number; run: number };
const cache = new Map<ModelName, Promise<{ gltf: GLTF; scale: number; gait: Gait }>>();

/**
 * Measures the walk and run clips: how far a foot travels front to back each step,
 * two steps a cycle. Playing a clip at exactly this speed keeps the feet planted
 * (no sliding), which is most of what makes a walk look real.
 */
function measureGait(gltf: GLTF, scale: number): Gait {
  const root = cloneSkinned(gltf.scene);
  const foot = root.getObjectByName("FootL");
  const mixer = new THREE.AnimationMixer(root);
  const pace = (name: string, fallback: number) => {
    const clip = gltf.animations.find((c) => c.name === name);
    if (!clip || !foot) return fallback;
    mixer.stopAllAction();
    mixer.clipAction(clip).reset().play();
    const v = new THREE.Vector3();
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i <= 60; i++) {
      mixer.setTime((clip.duration * i) / 60);
      root.updateMatrixWorld(true);
      foot.getWorldPosition(v);
      min = Math.min(min, v.z);
      max = Math.max(max, v.z);
    }
    const speed = ((max - min) * 2 * scale) / clip.duration;
    return speed > 0.3 ? speed : fallback;
  };
  return { walk: pace("Walk", 1.3), run: pace("Run", 2.5) };
}

/** Loads a model once; later calls get the same promise. */
function load(name: ModelName) {
  let p = cache.get(name);
  if (!p) {
    p = loader.loadAsync(`/models/${name}.glb`).then((gltf) => {
      // Measure the model once, so every copy can be scaled to a real human height.
      gltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gltf.scene, true);
      const scale = HEIGHT / Math.max(0.01, box.max.y - box.min.y);
      return { gltf, scale, gait: measureGait(gltf, scale) };
    });
    cache.set(name, p);
  }
  return p;
}

export type Human = {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  head: THREE.Object3D | undefined; // for sunglasses
  gait: Gait; // the natural speed of its walk and run clips
};

/**
 * A ready-to-use copy of a model, with its own materials so recolouring one person
 * (skin tone, sneakers) doesn't change everyone else.
 */
export async function makeHuman(name: ModelName, skin: number): Promise<Human> {
  const { gltf, scale, gait } = await load(name);
  const root = cloneSkinned(gltf.scene);
  root.scale.setScalar(scale);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.frustumCulled = false; // skinned bounds don't follow the animation
    const own = (m: THREE.Material) => {
      const c = (m as THREE.MeshStandardMaterial).clone();
      // Indian skin tones and dark hair, whatever colours the pack came with.
      if (/^Skin/.test(c.name)) c.color.setHex(skin);
      if (/^Hair/.test(c.name) || c.name === "Eyebrows") c.color.setHex(0x1b1512);
      return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material);
  });
  const mixer = new THREE.AnimationMixer(root);
  const actions: Record<string, THREE.AnimationAction> = {};
  for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);
  return { root, mixer, actions, head: root.getObjectByName("Head"), gait };
}

/** Starts loading every model in the background, so they're ready when the city needs them. */
export const preloadHumans = () => MODELS.forEach((m) => void load(m).catch(() => {}));

// ---------- Props: cars and the cow (CC0, KayKit and Quaternius, see CREDITS.md) ----------

export type PropName = "car_hatchback" | "car_taxi_kay" | "car_taxi_q" | "cow" | "tree_a" | "tree_b" | "tree_c" | "tree_acacia";
const propCache = new Map<PropName, Promise<GLTF>>();

/**
 * A copy of a prop model, scaled so its length (front to back) is `size` metres
 * (or its height, with fit "height") and standing on the ground.
 * Comes with a mixer if the model has animations.
 */
export async function makeProp(name: PropName, size: number, fit: "length" | "height" = "length") {
  let p = propCache.get(name);
  if (!p) propCache.set(name, (p = loader.loadAsync(`/models/${name}.glb`)));
  const gltf = await p;
  const root = cloneSkinned(gltf.scene);
  root.updateMatrixWorld(true); // a fresh clone has no world matrices yet; measure needs them
  const box = new THREE.Box3().setFromObject(root, true);
  const dims = box.getSize(new THREE.Vector3());
  root.scale.setScalar(size / Math.max(fit === "height" ? dims.y : Math.max(dims.x, dims.z), 0.01));
  root.updateMatrixWorld(true);
  const fitted = new THREE.Box3().setFromObject(root, true);
  root.position.y = -fitted.min.y; // wheels and hooves on the ground
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      // Only animated (skinned) meshes need culling off: their bounds don't follow the
      // animation. Trees and cars keep it on, so off-screen ones cost nothing to draw.
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.frustumCulled = false;
    }
  });
  const holder = new THREE.Group();
  holder.add(root);
  const mixer = gltf.animations.length ? new THREE.AnimationMixer(root) : null;
  const clips = Object.fromEntries(gltf.animations.map((c) => [c.name, c]));
  return { holder, mixer, clips, alongX: dims.x > dims.z };
}
