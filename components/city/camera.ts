// The city camera (camera-systems skill). Three views:
//   third — behind and above you; drag the screen to orbit and look around
//   first — through your own eyes; drag to look, the joystick walks
//   map   — high above, to see the whole neighbourhood
//
// Rules from the skill: yaw and pitch live on their own (not on the player), pitch is
// clamped so the camera never flips, smoothing uses 1 - exp(-rate * dt) so it feels the
// same at any frame rate, and in third person a ray pulls the camera in front of walls.

import * as THREE from "three";

export type View = "third" | "first" | "map";

const EYE = 1.55; // eye height in metres
const THIRD_DIST = 7.5;
const MAP_DIST = 32;
const SENSITIVITY = 0.005; // radians per pixel dragged

export function createCameraRig(camera: THREE.PerspectiveCamera, colliders: THREE.Object3D[]) {
  let view: View = "third";
  let yaw = 0; // 0 = camera south of the player, looking north
  let orbitPitch = 0.45; // third person: how high above you the camera sits (radians)
  let lookPitch = -0.1; // first person: up/down look angle (radians, negative = down)
  let snap = true; // jump straight to the goal (after a view change) instead of easing

  const goal = new THREE.Vector3();
  const head = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const dir = new THREE.Vector3();

  return {
    get view() {
      return view;
    },
    setView(v: View) {
      view = v;
      snap = true;
    },
    /** Drag on the screen: dx, dy in pixels. */
    look(dx: number, dy: number) {
      yaw -= dx * SENSITIVITY;
      if (view === "first") lookPitch = clamp(lookPitch - dy * SENSITIVITY, -1.2, 1.2);
      else if (view === "third") orbitPitch = clamp(orbitPitch + dy * SENSITIVITY, 0.12, 1.25);
    },
    /** Turn left or right (Q / E keys), in radians. */
    turn(radians: number) {
      yaw += radians;
    },
    /**
     * Turn joystick input (x = right, z = down the screen) into a walking direction on the
     * ground, relative to where the camera faces: "up" on the stick always walks away from you.
     */
    toWorld(ix: number, iz: number) {
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw); // forward
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw); // right
      return { x: rx * ix - fx * iz, z: rz * ix - fz * iz };
    },
    update(dt: number, player: THREE.Vector3, smooth: boolean) {
      head.set(player.x, EYE, player.z);

      if (view === "first") {
        camera.position.copy(head);
        dir.set(-Math.sin(yaw) * Math.cos(lookPitch), Math.sin(lookPitch), -Math.cos(yaw) * Math.cos(lookPitch));
        camera.lookAt(head.x + dir.x, head.y + dir.y, head.z + dir.z);
        snap = false;
        return;
      }

      const dist = view === "map" ? (camera.aspect < 1 ? MAP_DIST * 1.25 : MAP_DIST) : THIRD_DIST;
      const pitch = view === "map" ? 0.95 : orbitPitch;
      dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

      // In third person, stop the camera in front of any wall between it and you.
      let reach = dist;
      if (view === "third") {
        ray.set(head, dir);
        ray.far = dist;
        const hit = ray.intersectObjects(colliders, false)[0];
        if (hit) reach = Math.max(1.2, hit.distance - 0.4);
      }
      goal.copy(head).addScaledVector(dir, reach);

      const t = snap || !smooth ? 1 : 1 - Math.exp(-10 * dt);
      camera.position.lerp(goal, t);
      camera.lookAt(head.x, view === "map" ? 0 : head.y - 0.2, head.z);
      snap = false;
    },
  };
}

export type CameraRig = ReturnType<typeof createCameraRig>;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
