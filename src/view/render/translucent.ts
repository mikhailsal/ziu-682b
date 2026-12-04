// Translucent layers (plan, section 7.4, ENG 19). Transparency belongs to a whole layer. Order of
// the passes: the opaque layers, then for every translucent layer a depth pre-pass (colour writes
// off, so only the nearest surface of the layer stays in the depth buffer) and the colour pass
// that draws just that nearest surface. Layers are drawn from the far one to the near one.
//
// Limit found by the probe: the order is per layer, not per pixel. Layers must be separate shells;
// two layers that interleave in depth show a wrong blend order where they interleave.
import { DoubleSide, LessEqualDepth, MeshBasicMaterial, Vector3 } from 'three';
import type { Camera, Material, Scene, WebGLRenderer } from 'three';
import { CHANNEL_TRANSLUCENT, maskOf, applyChannels } from './layers';

export interface TranslucentLayer {
  name: string;
  /** Index among the layers; its channel is CHANNEL_TRANSLUCENT + index. */
  index: number;
  alpha: number;
  /** Tie-break of the far-to-near order for layers whose centres coincide (nested shells): inner first. */
  rank: number;
  /** World-space centre of the layer, for the order. */
  center: Vector3;
  materials: Material[];
}

/** Makes a material the colour pass of a translucent layer. */
export function styleTranslucent(material: Material, alpha: number): void {
  material.transparent = true;
  material.opacity = alpha;
  material.depthWrite = false;
  material.depthFunc = LessEqualDepth;
  material.side = DoubleSide;
}

/** Sets the transparency of a whole layer. */
export function setLayerAlpha(layer: TranslucentLayer, alpha: number): void {
  layer.alpha = alpha;
  for (const material of layer.materials) material.opacity = alpha;
}

/** The pre-pass material: writes depth of both faces, no colour. */
export function createPrepassMaterial(): MeshBasicMaterial {
  return new MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: DoubleSide });
}

const viewPoint = new Vector3();

/** The layers from the far one to the near one by the view-space depth of their centres. */
export function sortFarToNear(
  layers: readonly TranslucentLayer[],
  camera: Camera,
): TranslucentLayer[] {
  camera.updateMatrixWorld();
  const depth = (layer: TranslucentLayer): number =>
    -viewPoint.copy(layer.center).applyMatrix4(camera.matrixWorldInverse).z;
  return [...layers].sort((a, b) => {
    const difference = depth(b) - depth(a);
    return Math.abs(difference) > 1e-6 ? difference : a.rank - b.rank;
  });
}

/** Draws the layers (already sorted) over the opaque picture in the current target. */
export function renderTranslucent(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  layers: readonly TranslucentLayer[],
  prepass: MeshBasicMaterial,
  onPass: (name: string, draw: () => void) => void,
): void {
  const mask = camera.layers.mask;
  for (const layer of layers) {
    applyChannels(camera, maskOf(CHANNEL_TRANSLUCENT + layer.index));
    onPass(`depth ${layer.name}`, () => {
      scene.overrideMaterial = prepass;
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
    });
    onPass(`colour ${layer.name}`, () => {
      renderer.render(scene, camera);
    });
  }
  camera.layers.mask = mask;
}
