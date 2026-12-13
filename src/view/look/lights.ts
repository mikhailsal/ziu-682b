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
  /**
   * Turns the sun to another direction (from the model towards the sun). With `focus` the shadow
   * map covers these bounds only, so a detail a few centimetres deep keeps a sharp shadow; `gain`
   * multiplies the brightness of the sun. The caller asks the renderer for a new shadow map.
   */
  aim(direction: Vector3, focus?: Box3, gain?: number): void;
  dispose(): void;
}

/** The depth and the normal bias of the shadow of the whole model. */
const BIAS = -0.0004;
const NORMAL_BIAS = 0.01;
const SUN_INTENSITY = 2.4;

export const EXPOSURE = 1.05;
/**
 * A cloudless day: the sun this much brighter and the exposure this much lower than under the
 * overcast sky of the finished look, so a cast shadow is about three times darker than the
 * sunlit paint, as on a photograph taken in direct sun.
 */
export const HARD_SUN = { gain: 2.6, exposure: 0.55 } as const;

/** Tone mapping and shadows of the finished look; the form look leaves the renderer as it is. */
export function prepareRenderer(renderer: WebGLRenderer): void {
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
}

/** The sun, the fill and the ground under a model with the given bounds, metres. */
export function makeSunRig(bounds: Box3): SunRig {
  const centre = bounds.getCenter(new Vector3());
  const reach = bounds.getSize(new Vector3()).length() / 2 + 0.5;
  const sun = new DirectionalLight(0xfff4e2, SUN_INTENSITY);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  sun.shadow.camera.near = 0.1;
  sun.shadow.radius = 3;
  const aim = (direction: Vector3, focus?: Box3, gain = 1): void => {
    sun.intensity = SUN_INTENSITY * gain;
    const middle = focus?.getCenter(new Vector3()) ?? centre;
    const half = focus === undefined ? reach : focus.getSize(new Vector3()).length() / 2;
    // with a focus the sun still stands outside the whole model: a far caster shades the focus
    const away = focus === undefined ? reach * 3 : half + reach * 3;
    sun.position.copy(middle).addScaledVector(direction, away);
    sun.target.position.copy(middle);
    const lens = sun.shadow.camera;
    lens.left = -half;
    lens.right = half;
    lens.top = half;
    lens.bottom = -half;
    lens.far = away + (focus === undefined ? reach * 3 : half);
    lens.updateProjectionMatrix();
    // a narrow map needs less bias: one texel of depth, three along the normal
    const texel = (2 * half) / SHADOW_MAP_SIZE;
    const narrow = focus !== undefined;
    sun.shadow.bias = narrow ? -Math.min(-BIAS, texel / (lens.far - lens.near)) : BIAS;
    sun.shadow.normalBias = narrow ? Math.min(NORMAL_BIAS, 3 * texel) : NORMAL_BIAS;
  };
  aim(SUN_DIRECTION);
  const fill = new HemisphereLight(0xdfe8f2, 0x4a4d50, 0.25);
  const groundGeometry = new PlaneGeometry(reach * 6, reach * 6);
  const groundMaterial = new ShadowMaterial({ opacity: 0.38 });
  const ground = new Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(centre.x, 0, centre.z);
  ground.receiveShadow = true;
  return {
    objects: [sun, sun.target, fill, ground],
    aim,
    dispose() {
      sun.shadow.map?.dispose();
      sun.dispose();
      fill.dispose();
      groundGeometry.dispose();
      groundMaterial.dispose();
    },
  };
}
