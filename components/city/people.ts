// People in the city. Each person starts as a simple block figure (head, body, arms, legs)
// so the city appears at once; when their animated human model (humans.ts) has loaded,
// the blocks are swapped for it. If a model can't load, the block figure just stays.
// The rest of the game only calls walk(), wave() and tick(), so it doesn't care which.

import * as THREE from "three";
import { makeHuman, type Human, type ModelName } from "./models";

export type Look = { shirt: number; pants?: number; skin?: number; hair?: number; wearing?: string[]; model?: ModelName };

export type Person = {
  group: THREE.Group;
  /** Swing arms and legs. phase grows with distance walked; amount 0 = standing, 1 = full stride. */
  walk: (phase: number, amount: number) => void;
  /** Raise the right arm and wave it (for people who want to talk to you). */
  wave: (time: number) => void;
  /** Advance the model's animation by dt seconds (call once per frame). */
  tick: (dt: number) => void;
  /**
   * Walk or run at this ground speed (metres a second; 0 = stand). Blends the idle, walk
   * and run clips and plays them at the speed that keeps the feet planted.
   */
  move: (speed: number) => void;
  /** True once the animated model has replaced the block figure. */
  animated: () => boolean;
};

// Shared shapes: made once and reused by every person, which keeps memory low on phones.
const geo = {
  body: new THREE.CapsuleGeometry(0.3, 0.55, 4, 10),
  head: new THREE.SphereGeometry(0.26, 14, 10),
  hair: new THREE.SphereGeometry(0.27, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  limb: new THREE.CapsuleGeometry(0.09, 0.45, 3, 6),
};

// Indian skin tones, from lighter to deeper.
const SKINS = [0x9c6a4a, 0x7a5038, 0xb07d5a, 0x8d5f43, 0x6b4430];

export function makePerson(look: Look, seed = 0): Person {
  const mat = (color: number) => new THREE.MeshStandardMaterial({ color });
  const skinTone = look.skin ?? SKINS[seed % SKINS.length];
  const skin = mat(skinTone);
  const pants = mat(look.pants ?? 0x334155);
  const shirt = mat(look.shirt);

  const g = new THREE.Group();

  const body = new THREE.Mesh(geo.body, shirt);
  body.position.y = 1.0;
  const head = new THREE.Mesh(geo.head, skin);
  head.position.y = 1.62;
  const hair = new THREE.Mesh(geo.hair, mat(look.hair ?? 0x1f1a17));
  hair.position.y = 1.67;

  // A limb hangs below its pivot: the pivot sits at the joint, the mesh halfway down.
  const limb = (m: THREE.Material, x: number, y: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const mesh = new THREE.Mesh(geo.limb, m);
    mesh.position.y = -0.3;
    mesh.castShadow = true;
    pivot.add(mesh);
    return pivot;
  };
  const legL = limb(pants, -0.14, 0.62);
  const legR = limb(pants, 0.14, 0.62);
  const armL = limb(shirt, -0.4, 1.3);
  const armR = limb(shirt, 0.4, 1.3);

  // Things bought in the story show up on you (story idea 1).
  if (look.wearing?.includes("sneakers")) {
    const shoe = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x22d3ee, emissiveIntensity: 0.25 });
    for (const leg of [legL, legR]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.34), shoe);
      s.position.set(0, -0.6, 0.06);
      leg.add(s);
    }
  }
  const shades = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.09, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x0a0a0a, metalness: 0.6, roughness: 0.2 }),
  );
  shades.position.set(0, 1.66, 0.25);
  if (look.wearing?.includes("shades")) g.add(shades);

  body.castShadow = head.castShadow = true;
  const blocks = new THREE.Group();
  blocks.add(body, head, hair, legL, legR, armL, armR);
  g.add(blocks);

  // ---- The animated model, once it has loaded ----
  let human: Human | null = null;
  let current: THREE.AnimationAction | null = null;
  let moving = false; // the idle/walk/run blend is running (see move)
  const play = (name: string) => {
    const next = human?.actions[name];
    if (!next || next === current) return;
    if (moving) stopBlend();
    next.reset().fadeIn(0.2).play();
    current?.fadeOut(0.2);
    current = next;
  };
  if (look.model) {
    makeHuman(look.model, skinTone)
      .then((h) => {
        human = h;
        g.remove(blocks);
        g.add(h.root);
        // Bought sneakers: the model's shoes turn white with a little glow.
        if (look.wearing?.includes("sneakers")) {
          h.root.traverse((o) => {
            const m = o as THREE.Mesh;
            if (m.isMesh && /Feet$/.test(m.name)) m.material = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x22d3ee, emissiveIntensity: 0.3 });
          });
        }
        shades.position.set(0, 1.5, 0.2); // eye height on the model
        // Start each person at a different point of their idle, so a crowd doesn't move in sync.
        play("Idle");
        h.mixer.update(Math.random() * 2);
      })
      .catch(() => {}); // keep the block figure
  }

  // ---- Walking and running: one blend of three clips, weighted by speed ----
  const LOCO = ["Idle", "Walk", "Run"] as const;
  const stopBlend = () => {
    for (const n of LOCO) human?.actions[n]?.fadeOut(0.2);
    moving = false;
  };
  const move = (speed: number) => {
    const a = human?.actions;
    if (!human || !a?.Idle || !a.Walk || !a.Run) return;
    const { Idle: idle, Walk: walk, Run: run } = a;
    if (!moving) {
      current?.fadeOut(0.2);
      current = null;
      for (const x of [idle, walk, run]) {
        x.reset().play();
        x.setEffectiveWeight(0);
      }
      moving = true;
    }
    const { walk: ws, run: rs } = human.gait;
    // Weights: idle → walk up to walking pace, then walk → run up to running pace.
    let wi = 0;
    let ww = 0;
    let wr = 0;
    if (speed <= ws) {
      ww = speed / ws;
      wi = 1 - ww;
    } else {
      wr = Math.min(1, (speed - ws) / (rs - ws));
      ww = 1 - wr;
    }
    idle.setEffectiveWeight(wi);
    walk.setEffectiveWeight(ww);
    run.setEffectiveWeight(wr);
    // One step rhythm for both clips: the cycle rate that covers this speed with the
    // blended stride. Walk and run share a phase, so the legs never cross out of step.
    const wd = walk.getClip().duration;
    const rd = run.getClip().duration;
    const stride = (ww * ws * wd + wr * rs * rd) / Math.max(0.001, ww + wr); // metres a cycle
    const cyclesPerSec = Math.max(0.4 / wd, speed / Math.max(0.1, stride)); // never slower than a slow shuffle
    walk.timeScale = cyclesPerSec * wd;
    run.timeScale = cyclesPerSec * rd;
    run.time = (walk.time / wd) * rd; // keep the run in step with the walk
    idle.timeScale = 1;
  };

  return {
    group: g,
    move,
    animated: () => human !== null,
    tick: (dt) => human?.mixer.update(dt),
    walk: (phase, amount) => {
      if (human) return play(amount > 0.1 ? "Walk" : "Idle");
      const swing = Math.sin(phase) * 0.7 * amount;
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
      armL.rotation.x = -swing * 0.8;
      armR.rotation.x = swing * 0.8;
      armR.rotation.z = 0;
    },
    wave: (time) => {
      if (human) return play("Wave");
      legL.rotation.x = legR.rotation.x = armL.rotation.x = 0;
      armR.rotation.x = 0;
      armR.rotation.z = 2.6 + Math.sin(time * 8) * 0.35; // arm up, hand going side to side
    },
  };
}
