// Selection outline (plan, section 7.4): a double contour, a light line of 2 px with a dark rim of
// 1 px outside it, so it reads on light skin and on dark equipment. Where an obstacle hides the part
// the contour is dashed. Two masks of the selected part are drawn: «full» (no depth test) and
// «visible» (tested against the depth of the scene colour pass); a full-screen pass finds the
// pixels near the full mask and styles them by their distance and by the visible mask.
import {
  AddEquation,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  Scene,
  Texture,
} from 'three';
import type { Camera, IUniform, Matrix4, WebGLRenderer, WebGLRenderTarget } from 'three';
import { FullscreenPass } from './fullscreen';
import { maskOf } from './layers';
import { createCapMaterial } from './section';
import type { SectionCut } from './section';

export const LIGHT_WIDTH = 2;
export const DARK_WIDTH = 1;
export const DASH_PERIOD = 4;
/** The mask is searched this far around a pixel. */
const REACH = LIGHT_WIDTH + DARK_WIDTH;

export type ContourPixel = 'light' | 'dark' | null;

/**
 * Reference of what the shader does for one pixel outside the part.
 * @param distance distance in pixels to the nearest pixel of the full mask
 * @param visible that nearest pixel is not hidden behind an obstacle
 */
export function contourAt(distance: number, visible: boolean, x: number, y: number): ContourPixel {
  if (distance > REACH + 0.5) return null;
  if (!visible && Math.floor((x + y) / DASH_PERIOD) % 2 !== 0) return null;
  return distance <= LIGHT_WIDTH ? 'light' : 'dark';
}

const FRAGMENT = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tMask;
uniform vec3 cLight;
uniform vec3 cDark;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 size = textureSize(tMask, 0);
  vec4 base = texelFetch(tColor, p, 0);
  gl_FragColor = vec4(base.rgb, 1.0);
  if (texelFetch(tMask, p, 0).g > 0.5) return;
  float best = 99.0;
  float visible = 0.0;
  for (int dy = -${String(REACH)}; dy <= ${String(REACH)}; dy++) {
    for (int dx = -${String(REACH)}; dx <= ${String(REACH)}; dx++) {
      float d = length(vec2(float(dx), float(dy)));
      if (d > ${String(REACH)}.5 || d >= best) continue;
      vec2 m = texelFetch(tMask, clamp(p + ivec2(dx, dy), ivec2(0), size - 1), 0).rg;
      if (m.g > 0.5) { best = d; visible = m.r; }
    }
  }
  if (best > ${String(REACH)}.5) return;
  if (visible < 0.5 && mod(floor((gl_FragCoord.x + gl_FragCoord.y) / ${String(DASH_PERIOD)}.0), 2.0) > 0.5) return;
  gl_FragColor = vec4(best <= ${String(LIGHT_WIDTH)}.0 ? cLight : cDark, 1.0);
}
`;

/** A selected part: its geometry and where it stands now. */
export interface SelectionItem {
  geometry: BufferGeometry;
  world: () => Matrix4;
}

function maskMaterial(red: number, green: number, depthTest: boolean): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color: new Color(red, green, 0),
    side: DoubleSide,
    depthTest,
    depthWrite: false,
    toneMapped: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    // the part is drawn again by another shader path: pull it toward the camera to win the depth test
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

export class Outline {
  private readonly maskScene = new Scene();
  private readonly meshes: { mesh: Mesh; item: SelectionItem }[] = [];
  private readonly visibleMaterial = maskMaterial(1, 0, true);
  private readonly fullMaterial = maskMaterial(0, 1, false);
  /** The cap of the selected part inside the section counts as visible: it is drawn there. */
  private readonly visibleCap = createCapMaterial({
    color: new Color(1, 0, 0),
    depthWrite: false,
    toneMapped: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });
  private readonly pass: FullscreenPass;
  private readonly colorUniform: IUniform<Texture> = { value: new Texture() };
  private readonly maskUniform: IUniform<Texture> = { value: new Texture() };

  constructor(light = new Color(1, 1, 0.85), dark = new Color(0.08, 0.08, 0.12)) {
    this.pass = new FullscreenPass(FRAGMENT, {
      tColor: this.colorUniform,
      tMask: this.maskUniform,
      cLight: { value: light },
      cDark: { value: dark },
    });
  }

  get active(): boolean {
    return this.meshes.length > 0;
  }

  /** Selects the parts to outline; an empty list clears the selection. */
  setSelection(items: readonly SelectionItem[]): void {
    for (const { mesh } of this.meshes) this.maskScene.remove(mesh);
    this.meshes.length = 0;
    for (const item of items) {
      const mesh = new Mesh(item.geometry);
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      this.maskScene.add(mesh);
      this.meshes.push({ mesh, item });
    }
  }

  /** Draws the full and the visible masks into the mask target (its depth is the scene depth). */
  renderMasks(
    renderer: WebGLRenderer,
    camera: Camera,
    maskTarget: WebGLRenderTarget,
    section: SectionCut | null,
  ): void {
    const previous = camera.layers.mask;
    camera.layers.mask = maskOf(0);
    for (const { mesh, item } of this.meshes) mesh.matrix.copy(item.world());
    this.maskScene.updateMatrixWorld(true);
    renderer.setRenderTarget(maskTarget);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    this.maskScene.overrideMaterial = this.visibleMaterial;
    renderer.render(this.maskScene, camera);
    this.maskScene.overrideMaterial = this.fullMaterial;
    renderer.render(this.maskScene, camera);
    this.maskScene.overrideMaterial = null;
    if (section !== null && this.meshes.length > 0) {
      section.drawCap(renderer, this.maskScene, camera, maskOf(0), this.visibleCap);
    }
    camera.layers.mask = previous;
  }

  /** Writes the scene colour with the contour over it into the output target (null is the canvas). */
  composite(
    renderer: WebGLRenderer,
    sceneTarget: WebGLRenderTarget,
    maskTarget: WebGLRenderTarget,
    output: WebGLRenderTarget | null,
  ): void {
    this.colorUniform.value = sceneTarget.texture;
    this.maskUniform.value = maskTarget.texture;
    renderer.setRenderTarget(output);
    this.pass.render(renderer);
  }

  dispose(): void {
    this.visibleMaterial.dispose();
    this.fullMaterial.dispose();
    this.visibleCap.dispose();
    this.pass.dispose();
  }
}
