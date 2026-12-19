// Lamp posts and trees between the camera and you turn see-through, so they never hide
// your character. (Pulling the camera in front of a thin pole, like we do for walls,
// would make it jump around; fading is what most third-person games do.)
//
// Raycasting against the tree models is the expensive part, so three-mesh-bvh builds a
// bounding-volume tree for each mesh once; after that each ray costs almost nothing.

import * as THREE from "three";
import { acceleratedRaycast, computeBoundsTree } from "three-mesh-bvh";

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const FADED_OPACITY = 0.25;

export function createSeeThrough(occluders: THREE.Object3D[]) {
  const roots = new Set(occluders);
  const ray = new THREE.Raycaster();
  const toHead = new THREE.Vector3();
  // Many trees share one material, so a faded tree gets its own faded copy (made once per
  // material) instead of fading every tree in the city.
  const fadedCopy = new Map<THREE.Material, THREE.Material>();
  const swapped = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>(); // mesh -> its real material

  const fadeOf = (m: THREE.Material) => {
    let f = fadedCopy.get(m);
    if (!f) {
      f = m.clone();
      f.transparent = true;
      f.opacity = FADED_OPACITY;
      f.depthWrite = false;
      fadedCopy.set(m, f);
    }
    return f;
  };

  /** The occluder (tree or lamp) an intersected mesh belongs to. */
  const rootOf = (o: THREE.Object3D | null) => {
    while (o && !roots.has(o)) o = o.parent;
    return o;
  };

  return {
    update(camera: THREE.Camera, head: THREE.Vector3) {
      // Models arrive while you play, so new meshes get their bounding tree here.
      for (const root of occluders) {
        root.traverse((o) => {
          const g = (o as THREE.Mesh).geometry;
          if ((o as THREE.Mesh).isMesh && g && !g.boundsTree) g.computeBoundsTree();
        });
      }

      toHead.subVectors(head, camera.position);
      const dist = toHead.length();
      ray.set(camera.position, toHead.normalize());
      ray.far = Math.max(0, dist - 0.3);
      const blocking = new Set<THREE.Object3D>();
      for (const hit of ray.intersectObjects(occluders, true)) {
        const root = rootOf(hit.object);
        if (root) blocking.add(root);
      }

      // Put back anything that no longer blocks the view.
      for (const [mesh, real] of swapped) {
        if (!blocking.has(rootOf(mesh)!)) {
          mesh.material = real;
          swapped.delete(mesh);
        }
      }
      // Fade everything that does.
      for (const root of blocking) {
        root.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh || swapped.has(mesh)) return;
          swapped.set(mesh, mesh.material);
          mesh.material = Array.isArray(mesh.material) ? mesh.material.map(fadeOf) : fadeOf(mesh.material);
        });
      }
    },
    /** Make everything solid again (first-person and map views don't need fading). */
    clear() {
      for (const [mesh, real] of swapped) mesh.material = real;
      swapped.clear();
    },
    dispose() {
      for (const f of fadedCopy.values()) f.dispose();
    },
  };
}
