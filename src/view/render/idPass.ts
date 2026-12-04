// The identifier pass: every pickable part is drawn into a 256x144 buffer in the colour of its id
// (ENG 17). The same buffer gives the share of visible pixels of a part, and one pixel of it
// answers a click. Hidden parts are not drawn, translucent layers are not in the channel, planes
// cut away what the section removes, so the picking rules fall out of what the pass draws.
//
// A batch stores its ids consecutively: id = pickBase + instance index. A plain mesh has one id
// (pickBase); a merged layer carries the id in the vertex attribute aPartId.
import {
  Color,
  NearestFilter,
  NoBlending,
  Plane,
  ShaderMaterial,
  UnsignedByteType,
  WebGLRenderTarget,
} from 'three';
import type { Camera, Object3D, Scene, WebGLRenderer } from 'three';
import { decodeId, visibleFraction } from './ids';
import { CHANNEL_OPAQUE, maskOf, applyChannels } from './layers';

export const ID_WIDTH = 256;
export const ID_HEIGHT = 144;

const VERTEX = /* glsl */ `
#include <common>
#include <batching_pars_vertex>
#include <clipping_planes_pars_vertex>
attribute float aPartId;
varying float vPart;
flat varying float vBatch;
void main() {
  #include <begin_vertex>
  #include <batching_vertex>
  #include <project_vertex>
  #include <clipping_planes_vertex>
  vPart = aPartId;
  vBatch = 0.0;
  #ifdef USE_BATCHING
    vBatch = getIndirectIndex(gl_DrawID);
  #endif
}
`;

const FRAGMENT = /* glsl */ `
#include <clipping_planes_pars_fragment>
uniform int uBase;
varying float vPart;
flat varying float vBatch;
void main() {
  #include <clipping_planes_fragment>
  int id = uBase + int(vPart + 0.5) + int(vBatch + 0.5);
  gl_FragColor = vec4(
    float(id & 255) / 255.0,
    float((id >> 8) & 255) / 255.0,
    float((id >> 16) & 255) / 255.0,
    1.0
  );
}
`;

export class IdPass {
  readonly target: WebGLRenderTarget;
  private readonly material: ShaderMaterial;
  private readonly pixels: Uint8Array;
  private readonly clear = new Color();

  /** The buffer is 256x144 as the plan has it; the probe also asks a finer one to explain differences. */
  constructor(
    readonly width = ID_WIDTH,
    readonly height = ID_HEIGHT,
  ) {
    this.target = new WebGLRenderTarget(width, height, {
      type: UnsignedByteType,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.pixels = new Uint8Array(width * height * 4);
    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uBase: { value: 0 } },
      clipping: true,
      blending: NoBlending,
    });
    this.material.onBeforeRender = (_renderer, _scene, _camera, _geometry, object: Object3D) => {
      const base: unknown = object.userData.pickBase;
      (this.material.uniforms.uBase as { value: number }).value =
        typeof base === 'number' ? base : 0;
      this.material.uniformsNeedUpdate = true;
    };
  }

  /** Draws the pickable channel into the buffer and keeps the pixels; the section plane is optional. */
  render(renderer: WebGLRenderer, scene: Scene, camera: Camera, section: Plane | null): void {
    const mask = camera.layers.mask;
    const clipping = renderer.clippingPlanes;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clear);
    renderer.clippingPlanes = section === null ? [] : [section];
    applyChannels(camera, maskOf(CHANNEL_OPAQUE));
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, false);
    scene.overrideMaterial = this.material;
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    renderer.readRenderTargetPixels(this.target, 0, 0, this.width, this.height, this.pixels);
    renderer.setClearColor(this.clear, alpha);
    renderer.clippingPlanes = clipping;
    camera.layers.mask = mask;
  }

  /** The id under a point given in normalised device coordinates (-1..1), after render(). */
  idAt(ndcX: number, ndcY: number): number {
    const x = Math.min(this.width - 1, Math.max(0, Math.floor((ndcX * 0.5 + 0.5) * this.width)));
    const y = Math.min(this.height - 1, Math.max(0, Math.floor((ndcY * 0.5 + 0.5) * this.height)));
    const at = (y * this.width + x) * 4;
    return decodeId(this.pixels[at] ?? 0, this.pixels[at + 1] ?? 0, this.pixels[at + 2] ?? 0);
  }

  /** Ids in the square of pixels of the given radius around a point (NDC), after render(). */
  idsNear(ndcX: number, ndcY: number, radius: number): number[] {
    const cx = Math.floor((ndcX * 0.5 + 0.5) * this.width);
    const cy = Math.floor((ndcY * 0.5 + 0.5) * this.height);
    const found: number[] = [];
    for (let y = Math.max(0, cy - radius); y <= Math.min(this.height - 1, cy + radius); y += 1) {
      for (let x = Math.max(0, cx - radius); x <= Math.min(this.width - 1, cx + radius); x += 1) {
        const at = (y * this.width + x) * 4;
        found.push(
          decodeId(this.pixels[at] ?? 0, this.pixels[at + 1] ?? 0, this.pixels[at + 2] ?? 0),
        );
      }
    }
    return found;
  }

  /** Share of the buffer a part covers, after render() (the `visibleFraction` of the tests). */
  fractionOf(id: number): number {
    return visibleFraction(this.pixels, id);
  }

  dispose(): void {
    this.target.dispose();
    this.material.dispose();
  }
}
