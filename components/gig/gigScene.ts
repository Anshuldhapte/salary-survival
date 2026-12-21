// Delivery rush: an endless-runner ride (like Subway Surfers) down a busy evening road.
//
//   Swipe left / right (or A, D, arrows) to change lane. Swipe up (or W, Space) to jump.
//   Ride through orange "Drop here" gates to deliver orders. Grab ₹ coins.
//   Hit a cow, car, auto, barrier or pothole and you lose time (crashSeconds).
//   Some cars and autos are moving, and some autos cut across lanes (watch the blinker).
//   A red magnet pulls in nearby coins for a few seconds.
//
// This file only plays the ride and counts deliveries and coins. What they pay is
// decided by the engine (lib/engine/gig.ts) when the ride ends.
//
// How the endless road works: you ride along -z. Things are placed ahead of you from a
// seeded random generator (same seed = same road), and anything left behind is hidden
// and reused further ahead (an object pool), so the ride never allocates while playing.

import * as THREE from "three";
import { SETTINGS } from "@/lib/engine/settings";
import { seededRng } from "@/lib/engine/rng";
import { makeAuto, makeCar, makeCow, swapIn } from "../city/traffic";
import { disposeTree } from "../city/props";
import { LANE_X, ROAD_WIDTH, makeBarrier, makeBreaker, makeCoin, makeGate, makeMagnet, makePothole, makeRoadsideBuilding, makeScooter } from "./track";

const G = SETTINGS.gig;
const AHEAD = 110; // metres ahead that are kept filled with things
const BEHIND = 12; // things this far behind you are recycled
const GRAVITY = 26;
const JUMP_SPEED = 8.5;
const LANE_SWITCH_RATE = 14; // how fast you slide between lanes (per second, exponential)
const HIT_GRACE = 1.2; // seconds you can't be hit again after a crash (you blink)

type Kind = "coin" | "gate" | "magnet" | "barrier" | "car" | "auto" | "cow" | "pothole" | "breaker";

/** Size along the road (half length), and whether jumping clears it. */
const SHAPE: Record<Kind, { half: number; jumpable: boolean }> = {
  coin: { half: 0.4, jumpable: false },
  gate: { half: 0.6, jumpable: false },
  magnet: { half: 0.5, jumpable: false },
  barrier: { half: 0.3, jumpable: false },
  car: { half: 1.9, jumpable: false },
  auto: { half: 1.3, jumpable: false },
  cow: { half: 1.0, jumpable: false },
  pothole: { half: 0.9, jumpable: true },
  breaker: { half: 0.5, jumpable: true },
};

/**
 * Something on the road. d = metres along the road; x = across it (follows the lane, or
 * slides when an auto changes lanes); speed > 0 for moving traffic; swerveTo = the lane an
 * auto will cut into (-1 = none); passed = you've gone by it (for "close call").
 */
type Thing = {
  kind: Kind;
  obj: THREE.Object3D;
  lane: number;
  d: number;
  x: number;
  speed: number;
  swerveTo: number;
  passed: boolean;
  active: boolean;
  done: boolean;
};

/** Things you crash into (coins, gates and magnets are picked up instead). */
const isBlocker = (k: Kind) => k !== "coin" && k !== "gate" && k !== "magnet";

export type RideEvents = {
  onCoin: () => void;
  onDeliver: () => void;
  onCrash: () => void;
  onMagnet: () => void;
  onStreak: (streak: number) => void; // every 10 coins in a row
  onCloseCall: () => void;
  onTick: (status: { timeLeft: number; coins: number; deliveries: number; magnetLeft: number }) => void;
  onEnd: (result: { coins: number; deliveries: number }) => void;
};

export type Ride = { start: () => void; dispose: () => void };

export function createRide(canvas: HTMLCanvasElement, seed: number, reduceMotion: boolean, ev: RideEvents): Ride {
  const rng = seededRng(seed);

  // ---- Renderer, scene, camera: an orange evening with fog hiding where the road appears ----
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const skyColor = new THREE.Color(0xf4a261);
  scene.background = skyColor;
  scene.fog = new THREE.Fog(skyColor, 45, AHEAD);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 200);
  let baseFov = 65; // set on resize; the view widens a little as you speed up
  scene.add(new THREE.HemisphereLight(0xffe2c4, 0x3b2f2a, 1.3));
  const sun = new THREE.DirectionalLight(0xffc48a, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 20, bottom: -20, near: 1, far: 60 });
  scene.add(sun, sun.target);

  // ---- The road: long strips that follow you, with lane dashes that scroll ----
  const ground = new THREE.Group();
  const strip = (w: number, x: number, color: number, y: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 400), new THREE.MeshStandardMaterial({ color }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, 0);
    m.receiveShadow = true;
    ground.add(m);
  };
  strip(200, 0, 0x5d6b4e, 0); // grass verge far out
  strip(ROAD_WIDTH + 6, 0, 0x8f8a80, 0.01); // pavements
  strip(ROAD_WIDTH, 0, 0x2f3238, 0.02); // the road
  scene.add(ground);
  const dashes: THREE.Mesh[] = [];
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf5f5f4 });
  for (let i = 0; i < 30; i++) {
    for (const x of [-1.1, 1.1]) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.8), dashMat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(x, 0.03, -i * 5);
      scene.add(d);
      dashes.push(d);
    }
  }

  // ---- Roadside buildings, recycled the same way as everything else ----
  const sides: { group: THREE.Group; d: number; length: number; side: number }[] = [];
  for (const side of [-1, 1]) {
    let d = -10;
    while (d < AHEAD + 40) {
      const b = makeRoadsideBuilding(rng, side);
      b.group.position.z = -(d + b.length / 2);
      scene.add(b.group);
      sides.push({ group: b.group, d: d + b.length / 2, length: b.length, side });
      d += b.length + 1 + rng() * 3;
    }
  }
  const sideSpan = AHEAD + 50; // a building that falls behind jumps this far ahead

  // ---- You ----
  const you = makeScooter();
  scene.add(you);

  // ---- The pool of things on the road ----
  const things: Thing[] = [];
  const make: Record<Kind, () => THREE.Object3D> = {
    coin: makeCoin,
    gate: makeGate,
    magnet: makeMagnet,
    barrier: makeBarrier,
    pothole: makePothole,
    breaker: makeBreaker,
    cow: () => {
      const g = makeCow();
      g.rotation.y = Math.PI / 2; // standing across the lane, as cows do
      swapInCow(g);
      return g;
    },
    car: () => {
      const { group } = makeCar([0xdc2626, 0xf5f5f4, 0x1d4ed8, 0x404040][things.length % 4]);
      swapIn(group, (["car_hatchback", "car_taxi_q", "car_taxi_kay"] as const)[things.length % 3], 3.8);
      group.rotation.y = Math.PI; // parked facing the same way you ride
      return group;
    },
    auto: () => {
      const { group } = makeAuto();
      group.rotation.y = Math.PI;
      // An orange blinker on the back, lit when the auto is about to cut across.
      const blinker = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 3 }),
      );
      blinker.name = "blinker";
      blinker.position.set(0, 1.0, -1.2);
      blinker.visible = false;
      group.add(blinker);
      return group;
    },
  };
  const take = (kind: Kind, lane: number, d: number) => {
    let t = things.find((x) => !x.active && x.kind === kind);
    if (!t) {
      t = { kind, obj: make[kind](), lane, d, x: 0, speed: 0, swerveTo: -1, passed: false, active: true, done: false };
      scene.add(t.obj);
      things.push(t);
    }
    t.active = true;
    t.done = false;
    t.lane = lane;
    t.d = d;
    t.x = kind === "breaker" ? 0 : LANE_X[lane];
    t.passed = false;
    // Some vehicles are moving; some autos will cut into the next lane (seeded, like the rest).
    const vehicle = kind === "car" || kind === "auto";
    t.speed = vehicle && rng() < 0.6 ? G.trafficSpeed * (0.8 + rng() * 0.4) : 0;
    t.swerveTo = kind === "auto" && rng() < 0.5 ? (lane === 1 ? (rng() < 0.5 ? 0 : 2) : 1) : -1;
    t.obj.visible = true;
    t.obj.position.set(t.x, 0, -d);
    return t;
  };

  // ---- Laying out the road ahead (seeded) ----
  let nextD = 30; // where the next row goes (metres along the road)
  let nextGateD = 45;
  let nextMagnetD = 120;
  const avgSpeed = (G.startSpeed + G.topSpeed) / 2;
  const coinLine = (lane: number, from: number, count: number, arc = false) => {
    for (let i = 0; i < count; i++) {
      const c = take("coin", lane, from + i * 2.2);
      // Over a jump, the coins arc up so you collect them mid-air.
      if (arc) c.obj.position.y = Math.sin((i / (count - 1)) * Math.PI) * 1.6;
      else c.obj.position.y = 0;
    }
  };
  const layRow = () => {
    const d = nextD;
    const free = Math.floor(rng() * 3);
    if (d >= nextGateD) {
      // A drop-off, with a trail of coins leading into it.
      take("gate", free, d + 8);
      coinLine(free, d - 4, 5);
      nextGateD = d + G.deliveryEverySeconds * avgSpeed;
      nextD = d + 16;
      return;
    }
    if (d >= nextMagnetD) {
      take("magnet", free, d - 6); // a magnet just before a long run of coins
      nextMagnetD = d + G.magnetEverySeconds * avgSpeed;
    }
    const roll = rng();
    if (roll < 0.5) {
      // Block one or two lanes; one lane always stays open, with coins in it.
      const blockers: Kind[] = ["cow", "car", "auto", "barrier", "pothole"];
      for (let lane = 0; lane < 3; lane++) {
        if (lane === free) continue;
        if (lane !== free && rng() < 0.35) continue; // sometimes only one lane is blocked
        take(blockers[Math.floor(rng() * blockers.length)], lane, d);
      }
      coinLine(free, d - 3, 4);
    } else if (roll < 0.75) {
      coinLine(free, d, 6 + Math.floor(rng() * 4));
    } else {
      // A speed breaker across the road: jump, and grab the arc of coins.
      take("breaker", 1, d);
      coinLine(free, d - 4.4, 5, true);
    }
    nextD = d + 13 + rng() * 9;
  };

  // ---- Input: swipes and keys ----
  let lane = 1;
  let x = LANE_X[1];
  let y = 0;
  let vy = 0;
  const left = () => (lane = Math.max(0, lane - 1));
  const right = () => (lane = Math.min(2, lane + 1));
  const jump = () => {
    if (y <= 0.001) vy = JUMP_SPEED;
  };
  const onKey = (e: KeyboardEvent) => {
    if (!running) return;
    const k = e.key.toLowerCase();
    if (k === "arrowleft" || k === "a") left();
    else if (k === "arrowright" || k === "d") right();
    else if (k === "arrowup" || k === "w" || k === " ") jump();
    else return;
    e.preventDefault();
  };
  let touch: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => (touch = { x: e.clientX, y: e.clientY });
  const onUp = (e: PointerEvent) => {
    if (!touch || !running) return;
    const dx = e.clientX - touch.x;
    const dy = e.clientY - touch.y;
    touch = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return jump(); // a tap also jumps
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) left();
      else right();
    } else if (dy < 0) jump();
  };
  window.addEventListener("keydown", onKey);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // A tall phone screen sees less road side to side, so widen the view a little.
    baseFov = w < h ? 72 : 60;
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  // ---- The ride ----
  let running = false;
  let finished = false;
  let dist = 0; // metres ridden
  let elapsed = 0; // seconds ridden
  let timeLeft: number = G.runSeconds;
  let coins = 0;
  let deliveries = 0;
  let grace = 0; // seconds of blinking after a crash
  let slow = 1; // speed multiplier, dips after a crash and recovers
  let shake = 0;
  const aura = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.35, 32),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.7, side: THREE.DoubleSide }),
  );
  aura.rotation.x = -Math.PI / 2;
  aura.visible = false;
  scene.add(aura);
  let tickWait = 0;
  let magnetLeft = 0; // seconds of coin magnet left
  let streak = 0; // coins in a row
  let lastCoin = -10; // when the last coin was grabbed (ride seconds)
  const timer = new THREE.Timer();
  timer.connect(document);

  const crash = () => {
    timeLeft = Math.max(0, timeLeft - G.crashSeconds);
    grace = HIT_GRACE;
    slow = 0.55;
    if (!reduceMotion) shake = 0.6;
    ev.onCrash();
  };

  /**
   * Moving traffic: vehicles drive forward, brake behind anything in their lane, and some
   * autos cut into the next lane once you're close (only if that lane is clear there,
   * so there's always a way through). Blinkers flash for a second before the cut.
   */
  const laneClear = (lane: number, d: number, self: Thing) =>
    !things.some((o) => o !== self && o.active && !o.done && isBlocker(o.kind) && Math.abs(o.x - LANE_X[lane]) < 1 && Math.abs(o.d - d) < 7);
  const moveTraffic = (dt: number) => {
    for (const th of things) {
      if (!th.active || (th.kind !== "car" && th.kind !== "auto")) continue;
      if (th.speed > 0) {
        const ahead = things.some(
          (o) => o !== th && o.active && isBlocker(o.kind) && Math.abs(o.x - th.x) < 1 && o.d > th.d && o.d - th.d < SHAPE[o.kind].half + SHAPE[th.kind].half + 1.5,
        );
        if (!ahead) th.d += th.speed * dt;
      }
      const gap = th.d - dist;
      const blinker = th.obj.getObjectByName("blinker");
      if (th.swerveTo >= 0) {
        if (gap < 22) {
          if (laneClear(th.swerveTo, th.d, th)) th.lane = th.swerveTo;
          th.swerveTo = -1; // it either cut across or changed its mind
        }
        if (blinker) blinker.visible = gap < 34 && Math.floor(elapsed * 6) % 2 === 0;
      } else if (blinker) blinker.visible = false;
      th.x += (LANE_X[th.lane] - th.x) * Math.min(1, dt * 3);
      th.obj.position.set(th.x, 0, -th.d);
    }
  };

  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const t = timer.getElapsed();

    if (running) {
      elapsed += dt;
      timeLeft -= dt;
      slow = Math.min(1, slow + dt * 0.5);
      const speed = (G.startSpeed + (G.topSpeed - G.startSpeed) * Math.min(1, elapsed / G.runSeconds)) * slow;
      dist += speed * dt;
      grace = Math.max(0, grace - dt);

      // Jumping.
      vy -= GRAVITY * dt;
      y = Math.max(0, y + vy * dt);
      if (y === 0) vy = 0;

      magnetLeft = Math.max(0, magnetLeft - dt);
      moveTraffic(dt);

      // Hits: anything in your lane, close along the road, that you're not above.
      for (const th of things) {
        if (!th.active || th.done) continue;
        // Close call: you slid past an obstacle mid-lane-change without touching it.
        if (!th.passed && th.d < dist - 0.5) {
          th.passed = true;
          if (isBlocker(th.kind) && th.kind !== "breaker" && Math.abs(th.x - x) < 1.9 && grace === 0) ev.onCloseCall();
        }
        const magnetised = th.kind === "coin" && magnetLeft > 0;
        const near = Math.abs(th.d - dist) < SHAPE[th.kind].half + (magnetised ? 1.2 : 0.5);
        const sameLane = th.kind === "breaker" || Math.abs(th.x - x) < (magnetised ? 3.5 : 1.1);
        if (!near || !sameLane) continue;
        if (th.kind === "coin") {
          // Arc coins sit in the air: you need to be roughly at their height (the magnet doesn't care).
          if (!magnetised && Math.abs(th.obj.position.y - y) > 1.2) continue;
          th.done = true;
          th.obj.visible = false;
          coins++;
          streak = elapsed - lastCoin < 1 ? streak + 1 : 1;
          lastCoin = elapsed;
          if (streak % 10 === 0) ev.onStreak(streak);
          ev.onCoin();
        } else if (th.kind === "magnet") {
          th.done = true;
          th.obj.visible = false;
          magnetLeft = G.magnetSeconds;
          ev.onMagnet();
        } else if (th.kind === "gate") {
          th.done = true;
          // Hide it once delivered: the camera rides behind you, so the gate would
          // otherwise sweep across the whole screen as you pass it.
          th.obj.visible = false;
          deliveries++;
          ev.onDeliver();
        } else if (SHAPE[th.kind].jumpable && y > 0.35) {
          continue; // cleared it
        } else if (grace === 0) {
          th.done = true;
          crash();
        }
      }

      if (timeLeft <= 0 && !finished) {
        finished = true;
        running = false;
        ev.onEnd({ coins, deliveries });
      }
      tickWait -= dt;
      if (tickWait <= 0) {
        tickWait = 0.1; // the HUD updates 10 times a second, not every frame
        ev.onTick({ timeLeft: Math.max(0, timeLeft), coins, deliveries, magnetLeft });
      }
    }

    // Keep the road ahead filled; recycle what's behind.
    while (nextD < dist + AHEAD) layRow();
    for (const th of things) {
      if (th.active && th.d < dist - BEHIND) {
        th.active = false;
        th.obj.visible = false;
      }
      if (!th.active) continue;
      if (th.kind === "coin") {
        th.obj.children[0].rotation.y = t * 4;
        // While the magnet is on, coins just ahead fly sideways towards you.
        if (magnetLeft > 0 && th.d - dist < 9 && th.d > dist) th.obj.position.x += (x - th.obj.position.x) * Math.min(1, dt * 6);
      }
      if (th.kind === "magnet") {
        th.obj.rotation.y = t * 3;
        th.obj.position.y = Math.sin(t * 4) * 0.15;
      }
    }
    for (const s of sides) {
      if (s.d < dist - 20) {
        s.d += sideSpan;
        s.group.position.z = -s.d;
      }
    }
    for (const dsh of dashes) if (-dsh.position.z < dist - 10) dsh.position.z -= 150;
    ground.position.z = -dist;

    // Slide between lanes; lean into the turn; blink while recovering from a crash.
    const target = LANE_X[lane];
    const before = x;
    x += (target - x) * (1 - Math.exp(-LANE_SWITCH_RATE * dt));
    you.position.set(x, y, -dist);
    you.rotation.z = THREE.MathUtils.clamp((before - x) * 6, -0.35, 0.35);
    you.visible = grace === 0 || Math.floor(t * 12) % 2 === 0;

    // Camera: behind and above, following your lane loosely; shakes on a crash.
    shake = Math.max(0, shake - dt * 1.5);
    const sx = shake * shake * Math.sin(t * 47) * 0.6;
    const sy = shake * shake * Math.sin(t * 59) * 0.4;
    camera.position.set(x * 0.7 + sx, 3.6 + y * 0.4 + sy, -dist + 6.2);
    camera.lookAt(x * 0.85, 1.2, -dist - 7);
    if (!reduceMotion) {
      // Sense of speed: the view widens as the ride speeds up (not with reduce motion on).
      const fast = running ? Math.min(1, elapsed / G.runSeconds) * slow : 0;
      const fov = baseFov + fast * 8;
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov += (fov - camera.fov) * Math.min(1, dt * 2);
        camera.updateProjectionMatrix();
      }
    }
    // A red glow ring round the scooter while the coin magnet is on.
    aura.visible = magnetLeft > 0 && (magnetLeft > 1.5 || Math.floor(t * 8) % 2 === 0);
    aura.position.set(x, 0.05, -dist);
    aura.rotation.z = t * 2;
    sun.target.position.set(0, 0, -dist - 5);
    sun.position.set(8, 18, -dist + 6);

    renderer.render(scene, camera);
  });

  return {
    start: () => {
      running = true;
    },
    dispose: () => {
      renderer.setAnimationLoop(null);
      timer.dispose();
      ro.disconnect();
      window.removeEventListener("keydown", onKey);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      disposeTree(scene);
      renderer.dispose();
    },
  };
}

/** The cow model replaces the box cow when it has loaded (keeps the box if it fails). */
function swapInCow(group: THREE.Group) {
  import("../city/models")
    .then(({ makeProp }) => makeProp("cow", 2.2))
    .then(({ holder, alongX }) => {
      holder.rotation.y = alongX ? Math.PI / 2 : 0;
      group.children.forEach((c) => (c.visible = false));
      group.add(holder);
    })
    .catch(() => {});
}
