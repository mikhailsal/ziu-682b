// The light of the finished look (plan, section 7.4): one sun with soft shadows, a weak fill from
// the sky, and a ground that shows only the shadow under the body.
import {
  ACESFilmicToneMapping,
  Box3,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PCFShadowMap,
  PlaneGeometry,
  ShadowMaterial,
  Vector3,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { SUN_DIRECTION } from './environment';

export const SHADOW_MAP_SIZE = 2048;

export interface SunRig {
  readonly objects: readonly Object3D[];
  dispose(): void;
}

/** Tone mapping and shadows of the finished look; the form look leaves the renderer as it is. */
export function prepareRenderer(renderer: WebGLRenderer): void {
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
}

/** The sun, the fill and the ground under a model with the given bounds, metres. */
export function makeSunRig(bounds: Box3): SunRig {
  const centre = bounds.getCenter(new Vector3());
  const reach = bounds.getSize(new Vector3()).length() / 2 + 0.5;
  const sun = new DirectionalLight(0xfff4e2, 2.4);
  sun.position.copy(centre).addScaledVector(SUN_DIRECTION, reach * 3);
  sun.target.position.copy(centre);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  sun.shadow.camera.left = -reach;
  sun.shadow.camera.right = reach;
  sun.shadow.camera.top = reach;
  sun.shadow.camera.bottom = -reach;
  sun.shadow.camera.near = 0.1;
  sun.shadow.camera.far = reach * 6;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.01;
  sun.shadow.radius = 3;
  const fill = new HemisphereLight(0xdfe8f2, 0x4a4d50, 0.25);
  const groundGeometry = new PlaneGeometry(reach * 6, reach * 6);
  const groundMaterial = new ShadowMaterial({ opacity: 0.38 });
  const ground = new Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(centre.x, 0, centre.z);
  ground.receiveShadow = true;
  return {
    objects: [sun, sun.target, fill, ground],
    dispose() {
      sun.shadow.map?.dispose();
      sun.dispose();
      fill.dispose();
      groundGeometry.dispose();
      groundMaterial.dispose();
    },
  };
}
