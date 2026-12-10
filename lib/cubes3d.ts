/**
 * Petits cubes en vraie 3D (three.js), communs à l'ouverture et au compte à rebours de l'accueil.
 * Même rendu que le prototype V1.11 : mêmes lumières, même matière, même taille de cube.
 */
import * as THREE from "three";
import type { RGB } from "./voxels";

// Rendu « à l'ancienne » de three.js, celui du prototype : couleurs prises telles quelles, sans conversion.
THREE.ColorManagement.enabled = false;

export { THREE };

export const color = (c: RGB) => new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255);

/** Un moteur de rendu transparent, net sur écran Retina sans trop chauffer le téléphone. */
export function renderer(cv: HTMLCanvasElement) {
  const r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: "high-performance" });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  r.outputColorSpace = THREE.LinearSRGBColorSpace;
  return r;
}

/** Lumière douce de face, une principale en haut à gauche, une petite de contre-jour : la même partout. */
export function lights(scene: THREE.Scene) {
  // ×π : three.js a changé l'unité des lumières depuis le prototype, on garde le même éclairage
  const P = Math.PI;
  scene.add(new THREE.AmbientLight(0xffffff, 0.62 * P));
  const a = new THREE.DirectionalLight(0xffffff, 0.9 * P);
  a.position.set(-2, 3, 3);
  scene.add(a);
  const b = new THREE.DirectionalLight(0xffffff, 0.35 * P);
  b.position.set(3, -1, 2);
  scene.add(b);
}

/** Un lot de cubes identiques (un seul appel de dessin pour tous), chacun avec sa couleur. */
export function cubes(max: number) {
  const im = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.18 }),
    max,
  );
  im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  im.frustumCulled = false;
  return im;
}

export function dispose(scene: THREE.Scene, r: THREE.WebGLRenderer) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    ([] as THREE.Material[]).concat(m.material ?? []).forEach((x) => x.dispose());
  });
  r.dispose();
}
