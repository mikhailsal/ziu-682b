// The frame: shadows, opaque layers, section caps, selection masks, translucent layers (depth
// pre-pass and colour per layer), the outline composite, and on demand the identifier pass. Every
// step is counted separately: draw calls and triangles submitted, so the debug panel can show both
// the scene counts and the sum over the passes (plan, section 7.5).
//
// The scene colour goes into a target with a depth-stencil texture; the mask target of the outline
// shares that texture, and the last pass writes the result to the output (null is the canvas).
// The scene must not set `background` (it would clear the target before every pass).
import {
  Color,
  DepthStencilFormat,
  DepthTexture,
  NearestFilter,
  UnsignedByteType,
  UnsignedInt248Type,
  WebGLRenderTarget,
} from 'three';
import type { Camera, DirectionalLight, Light, Scene, WebGLRenderer } from 'three';
import { ID_HEIGHT, ID_WIDTH, IdPass } from './idPass';
import { CHANNEL_OPAQUE, maskOf, applyChannels } from './layers';
import { shadowMapBytes } from './memory';
import type { TargetSpec } from './memory';
import { Outline } from './outline';
import { SectionCut } from './section';
import {
  createPrepassMaterial,
  renderTranslucent,
  sortFarToNear,
  type TranslucentLayer,
} from './translucent';

export interface PassStat {
  name: string;
  calls: number;
  triangles: number;
}

export interface FrameStats {
  passes: PassStat[];
  /** Draw calls and triangles submitted in the frame, summed over all passes. */
  calls: number;
  triangles: number;
  /** The scene counts: the colour passes only, every visible mesh once. */
  sceneCalls: number;
  sceneTriangles: number;
}

export interface FrameOptions {
  /** Also draw the identifier pass (it is on demand in the real view). */
  ids?: boolean;
  /** Shadow maps are rebuilt in this frame. */
  shadows?: boolean;
}

const isShadowLight = (light: Light): light is DirectionalLight =>
  'shadow' in light && (light as DirectionalLight).castShadow;

export class RenderPipeline {
  section: SectionCut | null = null;
  translucent: TranslucentLayer[] = [];
  readonly outline = new Outline();
  readonly ids = new IdPass();
  private sceneTarget: WebGLRenderTarget;
  private maskTarget: WebGLRenderTarget;
  private depthTexture: DepthTexture;
  private readonly prepass = createPrepassMaterial();
  private stats: PassStat[] = [];
  /** Raw (linear) colour: 32, 36, 44 of 255, so a read-back gives the same bytes. */
  readonly clearColor = new Color(32 / 255, 36 / 255, 44 / 255);
  private size = { width: 1, height: 1 };

  constructor(
    readonly renderer: WebGLRenderer,
    readonly scene: Scene,
    width: number,
    height: number,
  ) {
    renderer.autoClear = false;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.info.autoReset = false;
    ({
      depthTexture: this.depthTexture,
      sceneTarget: this.sceneTarget,
      maskTarget: this.maskTarget,
    } = this.makeTargets(width, height));
    this.size = { width, height };
  }

  private makeTargets(
    width: number,
    height: number,
  ): { depthTexture: DepthTexture; sceneTarget: WebGLRenderTarget; maskTarget: WebGLRenderTarget } {
    const depthTexture = new DepthTexture(width, height);
    depthTexture.format = DepthStencilFormat;
    depthTexture.type = UnsignedInt248Type;
    const options = {
      type: UnsignedByteType,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: true,
      stencilBuffer: true,
      depthTexture,
    };
    return {
      depthTexture,
      sceneTarget: new WebGLRenderTarget(width, height, options),
      maskTarget: new WebGLRenderTarget(width, height, options),
    };
  }

  /** New size of the output; the targets are made again. */
  resize(width: number, height: number): void {
    this.sceneTarget.dispose();
    this.maskTarget.dispose();
    this.depthTexture.dispose();
    ({
      depthTexture: this.depthTexture,
      sceneTarget: this.sceneTarget,
      maskTarget: this.maskTarget,
    } = this.makeTargets(width, height));
    this.size = { width, height };
  }

  /** The render targets and shadow maps in bytes, for the memory estimate. */
  targetSpecs(
    shadowSize: number,
    shadowCount: number,
  ): { targets: TargetSpec[]; shadowMaps: number } {
    const { width, height } = this.size;
    return {
      targets: [
        {
          name: 'scene colour + depth-stencil',
          width,
          height,
          colorBytes: 4,
          depthStencilBytes: 4,
        },
        { name: 'outline masks', width, height, colorBytes: 4, depthStencilBytes: 0 },
        {
          name: 'identifiers',
          width: ID_WIDTH,
          height: ID_HEIGHT,
          colorBytes: 4,
          depthStencilBytes: 4,
        },
      ],
      shadowMaps: shadowMapBytes(shadowSize) * shadowCount,
    };
  }

  private pass(name: string, draw: () => void): void {
    const { info } = this.renderer;
    info.reset();
    draw();
    this.stats.push({ name, calls: info.render.calls, triangles: info.render.triangles });
  }

  private shadowLights(): DirectionalLight[] {
    const found: DirectionalLight[] = [];
    this.scene.traverse((object) => {
      if ('isLight' in object && isShadowLight(object as Light))
        found.push(object as DirectionalLight);
    });
    return found;
  }

  /** Draws one frame into the output (null is the canvas) and returns the counts per pass. */
  render(camera: Camera, output: WebGLRenderTarget | null, options: FrameOptions = {}): FrameStats {
    const { renderer, scene } = this;
    this.stats = [];
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    renderer.clippingPlanes = this.section === null ? [] : [this.section.plane];
    const sceneMask = camera.layers.mask;
    // three draws the shadow maps inside renderer.render; the explicit call fails outside it
    const shadows = options.shadows === true && this.shadowLights().length > 0;
    if (shadows) renderer.shadowMap.needsUpdate = true;
    this.pass(shadows ? 'opaque + shadows' : 'opaque', () => {
      renderer.setRenderTarget(this.sceneTarget);
      renderer.setClearColor(this.clearColor, 1);
      renderer.clear(true, true, true);
      applyChannels(camera, maskOf(CHANNEL_OPAQUE));
      renderer.render(scene, camera);
    });
    const section = this.section;
    if (section !== null)
      this.pass('section stencil + cap', () => {
        section.render(renderer, scene, camera);
      });
    this.pass('outline masks', () => {
      this.outline.renderMasks(renderer, camera, this.maskTarget, this.section);
    });
    this.drawTranslucent(camera);
    this.pass('composite', () => {
      this.outline.composite(renderer, this.sceneTarget, this.maskTarget, output);
    });
    if (options.ids === true) {
      this.pass('identifiers', () => {
        this.ids.render(renderer, scene, camera, this.section?.plane ?? null);
      });
    }
    camera.layers.mask = sceneMask;
    renderer.clippingPlanes = [];
    renderer.setRenderTarget(null);
    return this.summary();
  }

  private drawTranslucent(camera: Camera): void {
    if (this.translucent.length === 0) return;
    this.renderer.setRenderTarget(this.sceneTarget);
    const sorted = sortFarToNear(this.translucent, camera);
    renderTranslucent(this.renderer, this.scene, camera, sorted, this.prepass, (name, draw) => {
      this.pass(name, draw);
    });
  }

  private summary(): FrameStats {
    const sum = (select: (pass: PassStat) => number, only?: (pass: PassStat) => boolean): number =>
      this.stats.filter(only ?? (() => true)).reduce((total, pass) => total + select(pass), 0);
    const colour = (pass: PassStat): boolean =>
      pass.name.startsWith('opaque') || pass.name.startsWith('colour');
    return {
      passes: this.stats,
      calls: sum((pass) => pass.calls),
      triangles: sum((pass) => pass.triangles),
      sceneCalls: sum((pass) => pass.calls, colour),
      sceneTriangles: sum((pass) => pass.triangles, colour),
    };
  }

  dispose(): void {
    this.sceneTarget.dispose();
    this.maskTarget.dispose();
    this.depthTexture.dispose();
    this.prepass.dispose();
    this.outline.dispose();
    this.ids.dispose();
    this.section?.dispose();
  }
}
