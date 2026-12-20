// A soft gradient sky: deeper blue overhead, fading to the haze colour at the horizon.
// It replaced three.js's physical Sky, whose bright sun disc and milky glow looked like
// a white glare on phones when you looked up. This dome has no sun disc and never gets
// brighter than a calm blue, and its horizon always equals the fog colour, so the edge
// of the town melts into the sky with no seam.

import * as THREE from "three";

export function createSkyDome() {
  const uniforms = {
    top: { value: new THREE.Color(0x4f8fd8) },
    horizon: { value: new THREE.Color(0x9cc3e4) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top;
      uniform vec3 horizon;
      varying vec3 vDir;
      void main() {
        // 0 at (and below) the horizon, 1 straight up; the curve keeps a wide pale band low down.
        float h = pow(clamp(vDir.y, 0.0, 1.0), 0.6);
        gl_FragColor = vec4(mix(horizon, top, h), 1.0);
      }`,
  });
  // Smaller than the camera's far plane, and moved with the camera, so it is never clipped.
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), material);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return { mesh, top: uniforms.top.value, horizon: uniforms.horizon.value };
}
