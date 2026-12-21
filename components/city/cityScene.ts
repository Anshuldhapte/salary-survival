// The 3D city, drawn with plain three.js (no React inside).
// It only DRAWS and MOVES the player; it never touches money or score.
// When the player walks up to a person (a "target"), it calls onReach(id) and
// the React screen (City.tsx) decides what happens.
//
// Built once per month screen and thrown away (dispose) when the screen closes.

import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { SETTINGS } from "@/lib/engine/settings";
import { PLACES, START, CHAI_STALL, SWIGGO_HUB } from "@/lib/city/world";
import { makeScooter } from "../gig/track";
import { buildDecor, buildPark } from "./blocks";
import { groundDistance, moveWithCollisions } from "@/lib/city/move";
import { findPath } from "@/lib/city/path";
import { makePerson, type Person } from "./people";
import { preloadHumans, type ModelName } from "./models";
import { buildGround, buildPlace, buildSkyline, buildStops, buildStreet, disposeTree, makeTextSprite, windowGlow } from "./props";
import { createTraffic } from "./traffic";
import { createSkyDome } from "./skyDome";
import { createCameraRig, type View } from "./camera";
import { createSeeThrough } from "./seeThrough";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode } from "postprocessing";

/**
 * Something the player can walk up to: a person with an event, the way home,
 * or a place to look at (the ATM, the mall window). The guide arrow ignores "info" spots.
 */
export type Target = { id: string; x: number; z: number; label: string; kind: "person" | "home" | "info" | "gig"; color: number;
  model?: ModelName; // which human model to show (people only)
};

export type CityScene = {
  setInput: (x: number, z: number) => void; // joystick, -1..1 each (x = right, z = down the screen)
  setTargets: (targets: Target[]) => void;
  setPaused: (paused: boolean) => void; // stops walking while a dialog is open
  setView: (view: View) => void; // third person, first person or map
  /** Walks to a target by itself (tapping a goal in the list). False if it isn't on the map. */
  walkToTarget: (id: string) => boolean;
  /** progress 0 = morning … 1 = evening; rainy = grey sky and rain (low happiness). */
  setDay: (progress: number, rainy: boolean) => void;
  dispose: () => void;
};

type Options = {
  reduceMotion: boolean;
  onReach: (id: string) => void;
  onStep?: () => void; // called on each footstep, for the sound
  wearing?: string[]; // things bought in the story, shown on your character
  spawn?: { x: number; z: number }; // where you appear (default: START)
};

export function createCityScene(canvas: HTMLCanvasElement, { reduceMotion, onReach, onStep, wearing = [], spawn = START }: Options): CityScene {
  // ---- Renderer, scene, camera ----
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); // phones: keep the pixel count sane
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // soft edges since r182
  // Tone mapping happens at the end of the effect chain below (ACES, film-like), so the
  // renderer itself leaves colours alone; its exposure value is still read by that effect.
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 0.9;

  const scene = new THREE.Scene();
  let disposed = false;
  // Far things fade into a soft blue haze that matches the sky at the horizon, so the
  // edge of the world melts into the sky instead of a white wall.
  scene.fog = new THREE.Fog(0x9cc3e4, 55, 120);

  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);

  // A calm gradient sky (no glaring sun disc): blue overhead, haze-coloured at the horizon.
  const sky = createSkyDome();
  const sunDir = new THREE.Vector3();
  scene.add(sky.mesh);

  // Soft light from all around (a studio "room" baked into an environment map), so
  // walls in shadow are never flat black, plus one sun for shape and shadows.
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envMap;
  // A real sunset photo (Poly Haven, CC0) replaces the studio light once it has loaded, so
  // car paint and windows reflect a warm evening sky. The studio light covers the wait.
  new HDRLoader().load("/env/sunset_1k.hdr", (hdr) => {
    if (disposed) return hdr.dispose();
    const next = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
    envMap.dispose();
    envMap = next;
    scene.environment = next;
  });
  scene.environmentIntensity = 0.4; // less glare off the sunset photo
  const fill = new THREE.HemisphereLight(0xdbeeff, 0x6f8f5f, 0.8);
  scene.add(fill);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.bias = -0.0005;
  // The shadow box follows the player (see the loop), so it can stay small and sharp.
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 90 });
  scene.add(sun, sun.target);

  buildGround(scene);
  windowGlow.length = 0; // forget last month's buildings
  const colliders = [...PLACES.map((p) => buildPlace(scene, p)), ...buildDecor(scene)]; // buildings the camera can't pass through
  const { bulb: lampGlow, occluders } = buildStreet(scene);
  const seeThrough = createSeeThrough([...occluders, ...buildPark(scene)]);
  buildStops(scene);
  // The Swiggo hub: a parked delivery scooter beside the rider who hands out shifts.
  const hubScooter = makeScooter();
  hubScooter.position.set(SWIGGO_HUB.x - 1.6, 0, SWIGGO_HUB.z - 0.4);
  hubScooter.rotation.y = 0.6;
  scene.add(hubScooter);
  // Raju behind his chai cart, and a customer with a cup. They stand and idle.
  const locals = [
    { person: makePerson({ shirt: 0xf5f5f4, model: "man_worker" }, 3), x: CHAI_STALL.x, z: CHAI_STALL.z + 2.6, turn: Math.PI },
    { person: makePerson({ shirt: 0xf472b6, model: "woman_casual2" }, 1), x: CHAI_STALL.x + 1.9, z: CHAI_STALL.z + 0.4, turn: -2.2 },
  ];
  for (const l of locals) {
    l.person.group.position.set(l.x, 0, l.z);
    l.person.group.rotation.y = l.turn;
    scene.add(l.person.group);
  }
  // People out for a stroll: they walk up and down quiet stretches of pavement (away from
  // doors and stalls), turning round at each end. Life in the street, no events.
  const strollers = SETTINGS.city.strollers.map((s, i) => {
    const person = makePerson({ shirt: 0x94a3b8, model: s.model }, 10 + i);
    const [ax, az, bx, bz] = s.path;
    person.group.position.set(ax, 0, az);
    scene.add(person.group);
    return { person, a: { x: ax, z: az }, b: { x: bx, z: bz }, toB: true, speed: 0, heading: Math.atan2(bx - ax, bz - az), pace: s.pace };
  });
  buildSkyline(scene);
  const rain = makeRain();
  scene.add(rain);
  const traffic = createTraffic(scene);

  // ---- Player ----
  preloadHumans(); // the human models load in the background; block figures stand in until then
  const you = makePerson({ shirt: 0x14b8a6, pants: 0x1e3a8a, skin: 0x8d5f43, wearing, model: "man_casual" });
  const player = you.group;
  player.position.set(spawn.x, 0, spawn.z);
  scene.add(player);
  // While developing, expose the player so tests in the browser console can read its position.
  if (process.env.NODE_ENV !== "production") Object.assign(window, { __cityPlayer: player });

  // A small arrow on the ground that points at the nearest person, so nobody gets lost.
  const guide = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 3), new THREE.MeshBasicMaterial({ color: 0xbef264 }));
  guide.rotation.x = Math.PI / 2;
  const guideHolder = new THREE.Group();
  guide.position.z = 1.4;
  guideHolder.add(guide);
  scene.add(guideHolder);

  // ---- Glow (bloom): lit windows, lamps and headlights bleed light at dusk ----
  // Only pixels brighter than the threshold glow, so daylight walls stay clean.
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 2 });
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(
    new EffectPass(
      camera,
      new BloomEffect({ luminanceThreshold: 0.9, luminanceSmoothing: 0.2, intensity: 0.9, mipmapBlur: true }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    ),
  );
  const fadeHead = new THREE.Vector3();

  // ---- Camera: third person by default; drag the screen to look around ----
  const rig = createCameraRig(camera, colliders);
  let dragFrom: { id: number; x: number; y: number; sx: number; sy: number; at: number } | null = null;
  // Tap to walk: a quick tap (not a drag) on the city walks you to that spot.
  // Easier than the joystick for many players: tap the person you want to meet.
  // The route being walked: points to pass through, found round lamp posts, benches and trees.
  let route: { x: number; z: number }[] = [];
  let stuckFor = 0; // seconds barely moving (usually a car is in the way)
  let replans = 0; // how many times we looked for a new way after getting stuck
  let walkGoal: { x: number; z: number } | null = null;
  const ray = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const tapMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.5, 24),
    new THREE.MeshBasicMaterial({ color: 0xd9f99d, transparent: true, opacity: 0.9, depthWrite: false }),
  );
  tapMarker.rotation.x = -Math.PI / 2;
  tapMarker.visible = false;
  scene.add(tapMarker);
  // Build the walking grid in the background, so the first tap or goal doesn't pause the game.
  setTimeout(() => findPath(player.position, player.position), 300);
  /** Walk to (x, z) by a route round obstacles. Returns false if there is no way there. */
  const goTo = (x: number, z: number, avoidCars = false) => {
    route = findPath(player.position, { x, z }, avoidCars ? traffic.solids() : []);
    stuckFor = 0;
    replans = 0;
    walkGoal = route.length ? route[route.length - 1] : null;
    if (walkGoal) tapMarker.position.set(walkGoal.x, 0.03, walkGoal.z);
    return route.length > 0;
  };
  const onPointerDown = (e: PointerEvent) => {
    if (dragFrom) return; // one finger looks; the joystick has its own
    dragFrom = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, at: e.timeStamp };
    try {
      canvas.setPointerCapture(e.pointerId); // keep getting moves even if the finger leaves the canvas
    } catch {
      // Some browsers refuse capture for synthetic or already-ended pointers; looking still works.
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragFrom || e.pointerId !== dragFrom.id || paused) return;
    rig.look(e.clientX - dragFrom.x, e.clientY - dragFrom.y);
    dragFrom.x = e.clientX;
    dragFrom.y = e.clientY;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (dragFrom?.id !== e.pointerId) return;
    const tap = e.type === "pointerup" && Math.hypot(e.clientX - dragFrom.sx, e.clientY - dragFrom.sy) < 12 && e.timeStamp - dragFrom.at < 350;
    dragFrom = null;
    if (!tap || paused) return;
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1), camera);
    const hit = ray.ray.intersectPlane(groundPlane, new THREE.Vector3());
    if (!hit || hit.distanceTo(player.position) > 45) return; // tapped the sky or far away
    goTo(hit.x, hit.z);
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("lostpointercapture", onPointerUp); // the phone took the touch away

  // ---- Input: joystick (from React) + keyboard (WASD or arrows) ----
  const stick = { x: 0, z: 0 };
  const keys = new Set<string>();
  const onKeyDown = (e: KeyboardEvent) => keys.add(e.key.toLowerCase());
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  const keyInput = () => {
    const k = (...names: string[]) => (names.some((n) => keys.has(n)) ? 1 : 0);
    return {
      x: k("d", "arrowright") - k("a", "arrowleft"),
      z: k("s", "arrowdown") - k("w", "arrowup"),
      turn: k("q") - k("e"), // Q / E turn the camera
    };
  };

  // ---- Targets (people with events, or the way home) ----
  type Live = { target: Target; group: THREE.Group; ring: THREE.Mesh; person: Person | null; armed: boolean };
  const live = new Map<string, Live>();

  const setTargets = (targets: Target[]) => {
    const wanted = new Set(targets.map((t) => t.id));
    for (const [id, l] of live) {
      if (wanted.has(id)) continue;
      scene.remove(l.group);
      disposeTree(l.group);
      live.delete(id);
    }
    for (const t of targets) {
      if (live.has(t.id)) continue;
      const group = new THREE.Group();
      group.position.set(t.x, 0, t.z);
      const person = t.kind === "person" || t.kind === "gig" ? makePerson({ shirt: t.color, model: t.model }, t.id.length) : null;
      if (person) group.add(person.group);
      const ringColor = t.kind === "home" ? 0xbef264 : t.kind === "info" ? 0x7dd3fc : t.kind === "gig" ? 0xf97316 : 0xfbbf24;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.0, 1.3, 32),
        new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.85 }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      group.add(ring);
      const accent = { home: "#bef264", info: "#7dd3fc", gig: "#f97316", person: "#fbbf24" }[t.kind];
      const bubble = makeTextSprite(t.label, accent);
      bubble.position.y = t.kind === "info" ? 2.2 : 3.1;
      group.add(bubble);
      scene.add(group);
      // A target only fires after the player has been away from it once,
      // so a new target that appears under your feet doesn't trigger instantly.
      // Except the way home: if you are already standing at your door when the last
      // card is done, the month should end, not wait for you to step out and back in.
      const near = groundDistance(player.position.x, player.position.z, t.x, t.z) < SETTINGS.city.reachRadius;
      live.set(t.id, { target: t, group, ring, person, armed: !near || t.kind === "home" });
    }
  };

  let paused = false;

  // ---- Resize with the box the canvas sits in ----
  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h, false);
    composer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  // ---- The loop: move, check targets, follow with the camera, draw ----
  const timer = new THREE.Timer();
  timer.connect(document);
  let walkTime = 0;
  let lastStep = 0;
  // Movement feel: speed eases up and down, and the body turns towards where it's going,
  // instead of jumping to full speed and snapping round.
  let speed = 0; // metres a second, right now
  let heading = player.rotation.y; // where the body faces (radians)
  const lastDir = { x: 0, z: 1 }; // keeps the slow-down gliding the way you were going
  let walked = 0; // metres walked, for footsteps

  // ---- Time of day and weather (story idea 6 and 1) ----
  // "want" is where the sky is heading; "now" eases towards it so changes feel gradual.
  const want = { day: 0, rain: 0 };
  const now = { day: 0, rain: 0 };
  const warm = new THREE.Color(0xff9a4d);
  const white = new THREE.Color(0xfff0d8);
  const clearFog = new THREE.Color(0x9cc3e4); // pleasant sky blue (was a pale beige that read as white)
  const duskFog = new THREE.Color(0x2b2d3f);
  const night = new THREE.Color(0x9fb4ff);
  const rainFog = new THREE.Color(0x8e98a1);
  const dayTop = new THREE.Color(0x3f7fcf);
  const duskTop = new THREE.Color(0x141a33);
  const rainTop = new THREE.Color(0x6b7682);
  const applySky = () => {
    const d = now.day;
    const r = now.rain;
    // The month runs from after office to night: the sun starts low in the west,
    // sets as you meet people, and the street lamps and windows come on.
    const elevation = 32 - d * 36; // 32° above the horizon down to just below it
    sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(250));
    const evening = Math.min(1, Math.max(0, (d - 0.3) / 0.7)); // golden hour, then dusk
    // Low sun is warm; after sunset the "sun" becomes cool moonlight, so you can still see.
    sun.color.copy(white).lerp(warm, Math.min(1, d * 1.6)).lerp(night, Math.max(0, (d - 0.75) / 0.25));
    sun.intensity = (2.4 - evening * 1.6) * (1 - r * 0.7);
    fill.intensity = 0.75 - evening * 0.25 - r * 0.25;
    for (const m of windowGlow) m.emissiveIntensity = Math.max(0, evening - 0.2) * 1.4;
    const fog = scene.fog as THREE.Fog;
    fog.color.copy(clearFog).lerp(duskFog, evening).lerp(rainFog, r);
    // The sky's horizon IS the fog colour (no seam); overhead is a deeper shade of the same mood.
    sky.horizon.copy(fog.color);
    sky.top.copy(dayTop).lerp(duskTop, evening).lerp(rainTop, r);
    fog.near = 55 - r * 30;
    fog.far = 120 - r * 55;
    lampGlow.emissiveIntensity = 0.3 + Math.max(evening, r) * 2.5;
    renderer.toneMappingExposure = 0.9 - r * 0.2 - evening * 0.1;
    rain.visible = r > 0.05;
    (rain.material as THREE.LineBasicMaterial).opacity = 0.5 * r;
  };
  applySky();

  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(Math.max(timer.getDelta(), 0), 0.1);
    const t = timer.getElapsed();

    // Joystick and keys add up; the length is capped at 1 so diagonals aren't faster.
    const k = keyInput();
    if (!paused && k.turn) rig.turn(k.turn * 2 * dt);
    let ix = stick.x + k.x;
    let iz = stick.z + k.z;
    const len = Math.hypot(ix, iz);
    if (len > 1) {
      ix /= len;
      iz /= len;
    }
    // The stick or keys always win over a tap; touching them cancels the tap walk.
    if (len > 0.05 && route.length) route = [];
    let w = len > 0.05 ? rig.toWorld(ix, iz) : null;
    // Reached the next point of the route: aim for the one after it.
    while (route.length > 1 && Math.hypot(route[0].x - player.position.x, route[0].z - player.position.z) < 0.4) route.shift();
    if (stuckFor > 0.8 && route.length && walkGoal) {
      // Something that moves (a car, the cow) is in the way: look for another way round,
      // a couple of times, and wait patiently in between instead of giving up.
      if (replans < 5) {
        const goal = walkGoal;
        const tries = replans + 1;
        goTo(goal.x, goal.z, true); // this time, walk round the cars in the way
        replans = tries;
      } else route = [];
    }
    if (!w && route.length && !paused) {
      const next = route[0];
      const dx = next.x - player.position.x;
      const dz = next.z - player.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.4 && route.length === 1) route = []; // arrived
      else w = { x: dx / d, z: dz / d };
    }
    tapMarker.visible = route.length > 0;
    const wantMove = !paused && w !== null;
    // How fast you want to go: the stick's tilt (a little = walk, all the way = jog);
    // a tap-walk goes at full pace.
    const C = SETTINGS.city;
    const wantSpeed = wantMove ? C.walkSpeed * (len > 0.05 ? Math.min(1, len) : 1) : 0;
    const rate = wantSpeed > speed ? C.speedUp : C.slowDown;
    speed += (wantSpeed - speed) * (1 - Math.exp(-rate * dt));
    if (speed < 0.05 && !wantMove) speed = 0;
    if (wantMove) {
      lastDir.x = w!.x;
      lastDir.z = w!.z;
    }
    const moving = speed > 0;
    if (!moving) {
      // Standing still: a car that rolls into you still nudges you aside, never through you.
      const held = moveWithCollisions(player.position.x, player.position.z, 0, 0, traffic.solids());
      player.position.x = held.x;
      player.position.z = held.z;
    }

    if (moving) {
      // "Up" on the stick walks away from the camera, whichever way it faces.
      const dir = lastDir;
      const step = speed * dt;
      const next = moveWithCollisions(player.position.x, player.position.z, dir.x * step, dir.z * step, traffic.solids());
      // Barely moved this frame while tap-walking = blocked; give up after a moment.
      stuckFor = Math.hypot(next.x - player.position.x, next.z - player.position.z) < step * 0.3 ? stuckFor + dt : 0;
      player.position.x = next.x;
      player.position.z = next.z;
      // Turn towards where you walk, quickly but not instantly (the short way round).
      const target = Math.atan2(dir.x, dir.z);
      const diff = Math.atan2(Math.sin(target - heading), Math.cos(target - heading));
      heading += diff * (1 - Math.exp(-C.turnRate * dt));
      player.rotation.y = heading;
      walkTime += dt;
      walked += step;
      // A footstep every step's length walked (longer steps when running).
      const footstep = Math.floor(walked / (0.7 + speed * 0.08));
      if (footstep !== lastStep) {
        lastStep = footstep;
        onStep?.();
      }
    }
    // The model blends idle, walk and run by speed, with its feet planted. The block
    // figure (shown while the model loads) swings its limbs instead.
    if (you.animated()) you.move(speed);
    else you.walk(walkTime * 10, moving && !reduceMotion ? 1 : 0);
    you.tick(dt);
    for (const l of locals) {
      l.person.walk(0, 0); // stand: plays the idle animation
      l.person.tick(dt);
    }
    for (const s of strollers) {
      const g = s.person.group.position;
      const goal = s.toB ? s.b : s.a;
      const dx = goal.x - g.x;
      const dz = goal.z - g.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.3) s.toB = !s.toB; // end of the stretch: turn round
      // Stop for the player rather than walk through them.
      const close = Math.hypot(player.position.x - g.x, player.position.z - g.z) < 1.4;
      const want = close || paused ? 0 : s.pace;
      s.speed += (want - s.speed) * (1 - Math.exp(-6 * dt));
      if (d > 0.01) {
        g.x += (dx / d) * s.speed * dt;
        g.z += (dz / d) * s.speed * dt;
        const target = Math.atan2(dx, dz);
        s.heading += Math.atan2(Math.sin(target - s.heading), Math.cos(target - s.heading)) * (1 - Math.exp(-5 * dt));
        s.person.group.rotation.y = s.heading;
      }
      if (s.person.animated()) s.person.move(s.speed);
      else s.person.walk(t * 6, s.speed > 0.2 ? 0.6 : 0);
      s.person.tick(dt);
    }
    // A small bounce only for the block figure; the real model's gait already has one.
    player.position.y = moving && !reduceMotion && !you.animated() ? Math.abs(Math.sin(walkTime * 10)) * 0.08 : 0;

    traffic.update(dt, t, player.position, !reduceMotion);

    // Ease the sky towards the time of day and the weather.
    const ease = reduceMotion ? 1 : 1 - Math.exp(-1.5 * dt);
    now.day += (want.day - now.day) * ease;
    now.rain += (want.rain - now.rain) * ease;
    applySky();
    if (rain.visible) moveRain(rain, player.position, dt);

    // Check every target; point the guide at the nearest one.
    let nearest: Live | null = null;
    let nearestDist = Infinity;
    for (const l of live.values()) {
      const d = groundDistance(player.position.x, player.position.z, l.target.x, l.target.z);
      // People who want to talk wave at you and turn to face you.
      if (l.person) {
        if (!reduceMotion) l.person.wave(t);
        l.person.tick(dt);
        l.person.group.rotation.y = Math.atan2(player.position.x - l.target.x, player.position.z - l.target.z);
      }
      if (l.target.kind !== "info" && l.target.kind !== "gig" && d < nearestDist) { // the arrow skips optional spots
        nearest = l;
        nearestDist = d;
      }
      if (!reduceMotion) l.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
      if (d >= SETTINGS.city.reachRadius) l.armed = true;
      else if (l.armed && !paused) {
        l.armed = false; // fire once per visit
        onReach(l.target.id);
      }
    }
    guideHolder.visible = !!nearest && nearestDist > 3;
    guideHolder.position.set(player.position.x, 0.1, player.position.z);
    if (nearest) guideHolder.rotation.y = Math.atan2(nearest.target.x - player.position.x, nearest.target.z - player.position.z);

    // In first person you don't see your own body (it would fill the screen).
    player.visible = rig.view !== "first";
    guideHolder.visible = guideHolder.visible && rig.view !== "first";
    rig.update(dt, player.position, !reduceMotion);

    // Keep the sun and its shadow box over the player, so shadows stay crisp everywhere.
    sun.target.position.set(player.position.x, 0, player.position.z);
    sky.mesh.position.copy(camera.position); // the sky travels with you, so it never ends
    sun.position.copy(sun.target.position).addScaledVector(sunDir, 40);

    if (rig.view === "third") seeThrough.update(camera, fadeHead.set(player.position.x, 1.2, player.position.z));
    else seeThrough.clear();

    composer.render(dt);
  });

  return {
    setInput: (x, z) => {
      stick.x = x;
      stick.z = z;
    },
    setTargets,
    setView: (v) => rig.setView(v),
    walkToTarget: (id) => {
      const l = live.get(id);
      if (!l || paused) return false;
      // A target that is already underfoot fires as soon as you step back onto it.
      l.armed = true;
      return goTo(l.target.x, l.target.z);
    },
    setDay: (progress, rainy) => {
      want.day = Math.min(1, Math.max(0, progress));
      want.rain = rainy ? 1 : 0;
    },
    setPaused: (p) => {
      paused = p;
      keys.clear(); // a key or thumb held when a dialog opens must not keep walking afterwards
      route = [];
      stick.x = stick.z = 0;
    },
    dispose: () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      timer.dispose();
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("lostpointercapture", onPointerUp);
      disposeTree(scene);
      envMap.dispose();
      seeThrough.dispose();
      composer.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}


// ---------- Rain ----------
// Short falling lines in a box that follows the player (no need to rain on the whole city).

const RAIN_DROPS = 700;
const RAIN_BOX = 24; // metres across
const RAIN_TOP = 18;

function makeRain() {
  const pos = new Float32Array(RAIN_DROPS * 6); // two points per drop
  for (let i = 0; i < RAIN_DROPS; i++) {
    const x = (Math.random() - 0.5) * RAIN_BOX;
    const y = Math.random() * RAIN_TOP;
    const z = (Math.random() - 0.5) * RAIN_BOX;
    pos.set([x, y, z, x, y - 0.5, z], i * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xc8d6e5, transparent: true, opacity: 0 }));
  rain.visible = false;
  rain.frustumCulled = false;
  return rain;
}

function moveRain(rain: THREE.LineSegments, around: THREE.Vector3, dt: number) {
  rain.position.set(around.x, 0, around.z);
  const pos = rain.geometry.attributes.position as THREE.BufferAttribute;
  const a = pos.array as Float32Array;
  const fall = 22 * dt;
  for (let i = 0; i < a.length; i += 6) {
    a[i + 1] -= fall;
    a[i + 4] -= fall;
    if (a[i + 4] < 0) {
      a[i + 1] += RAIN_TOP;
      a[i + 4] += RAIN_TOP;
    }
  }
  pos.needsUpdate = true;
}
