// Tools of the fixtures: a small scene with its own pipeline drawn into a render target, and pixel
// checks at named screen points. The colours are raw (linear) values so that a read-back gives the
// same bytes as the colour that was set, and a blend is plain arithmetic.
import {
  Color,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import type { BufferGeometry, WebGLRenderer } from 'three';
import { assignOpaque, assignTranslucent } from '../render/layers';
import { RenderPipeline } from '../render/pipeline';
import type { FrameOptions, FrameStats } from '../render/pipeline';
import { styleTranslucent } from '../render/translucent';
import type { TranslucentLayer } from '../render/translucent';

export type Rgb = readonly [number, number, number];

export const BACKGROUND: Rgb = [32, 36, 44];
export const CAP: Rgb = [255, 0, 255];
export const BODY: Rgb = [170, 170, 170];
export const EQUIPMENT: Rgb = [40, 160, 60];
export const RED: Rgb = [220, 60, 40];
export const BLUE: Rgb = [40, 80, 220];
export const LIGHT_CONTOUR: Rgb = [255, 255, 217];
export const DARK_CONTOUR: Rgb = [20, 20, 31];

export const rgb = ([r, g, b]: Rgb): Color => new Color(r / 255, g / 255, b / 255);

/** One checked point: where, what was expected, what was seen. */
export interface CheckResult {
  name: string;
  x: number;
  y: number;
  expected: string;
  got: string;
  ok: boolean;
}

export const near = (a: Rgb, b: Rgb, tolerance = 6): boolean =>
  a.every((value, i) => Math.abs(value - (b[i] ?? 0)) <= tolerance);

/** The colour that a layer of the given alpha gives over what is under it. */
export const blend = (top: Rgb, alpha: number, under: Rgb): Rgb => [
  Math.round(top[0] * alpha + under[0] * (1 - alpha)),
  Math.round(top[1] * alpha + under[1] * (1 - alpha)),
  Math.round(top[2] * alpha + under[2] * (1 - alpha)),
];

export const text = (value: Rgb): string => `(${value.join(', ')})`;

/** A scene, a camera, a pipeline and an output target of a given size. */
export class Rig {
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly pipeline: RenderPipeline;
  private output: WebGLRenderTarget;
  private pixels: Uint8Array = new Uint8Array(0);
  width: number;
  height: number;

  constructor(
    readonly renderer: WebGLRenderer,
    width: number,
    height: number,
    camera: { fov: number; z: number },
  ) {
    this.width = width;
    this.height = height;
    this.camera = new PerspectiveCamera(camera.fov, width / height, 0.05, 100);
    this.camera.position.set(0, 0, camera.z);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.pipeline = new RenderPipeline(renderer, this.scene, width, height);
    this.output = new WebGLRenderTarget(width, height, { depthBuffer: false });
  }

  /** Adds an opaque body; `capped` puts it into the channel the section closes. */
  addBody(geometry: BufferGeometry, color: Rgb, at: Vector3, capped = true): Mesh {
    const mesh = new Mesh(
      geometry,
      new MeshBasicMaterial({ color: rgb(color), toneMapped: false }),
    );
    mesh.position.copy(at);
    assignOpaque(mesh, capped);
    this.scene.add(mesh);
    return mesh;
  }

  /** Draws a frame and keeps its pixels. */
  render(options: FrameOptions = {}): FrameStats {
    const stats = this.pipeline.render(this.camera, this.output, options);
    this.pixels = new Uint8Array(this.width * this.height * 4);
    this.renderer.readRenderTargetPixels(this.output, 0, 0, this.width, this.height, this.pixels);
    return stats;
  }

  /** The colour of a pixel; y counts from the top. */
  pixel(x: number, y: number): Rgb {
    const px = Math.min(this.width - 1, Math.max(0, Math.round(x)));
    const py = Math.min(this.height - 1, Math.max(0, Math.round(y)));
    const at = ((this.height - 1 - py) * this.width + px) * 4;
    return [this.pixels[at] ?? 0, this.pixels[at + 1] ?? 0, this.pixels[at + 2] ?? 0];
  }

  /** The pixel of a world point (y from the top, not rounded). */
  project(point: Vector3): [number, number] {
    const p = point.clone().project(this.camera);
    return [(p.x * 0.5 + 0.5) * this.width, (-p.y * 0.5 + 0.5) * this.height];
  }

  /** New size of the output; the camera keeps its field of view. */
  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.output.dispose();
    this.output = new WebGLRenderTarget(width, height, { depthBuffer: false });
    this.pipeline.resize(width, height);
  }

  /** The point where the ray of a pixel meets the plane z = 0. */
  unprojectToPlane(x: number, y: number): Vector3 {
    const ndc = new Vector3((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1, 0.5);
    ndc.unproject(this.camera);
    const direction = ndc.sub(this.camera.position).normalize();
    return this.camera.position
      .clone()
      .addScaledVector(direction, -this.camera.position.z / direction.z);
  }

  dispose(): void {
    this.pipeline.dispose();
    this.output.dispose();
  }
}

/** Compares the pixel under a world point with an expected colour. */
export function colorCheck(
  rig: Rig,
  name: string,
  point: Vector3,
  expected: Rgb,
  label: string,
  tolerance = 6,
): CheckResult {
  const [x, y] = rig.project(point);
  const got = rig.pixel(x, y);
  return {
    name,
    x: Math.round(x),
    y: Math.round(y),
    expected: `${label} ${text(expected)}`,
    got: text(got),
    ok: near(got, expected, tolerance),
  };
}

/** Section answer at a named point: the cap colour inside the section, no cap outside. */
export function capCheck(rig: Rig, name: string, point: Vector3, inside: boolean): CheckResult {
  const [x, y] = rig.project(point);
  const got = rig.pixel(x, y);
  const isCap = near(got, CAP, 8);
  return {
    name,
    x: Math.round(x),
    y: Math.round(y),
    expected: inside ? 'закрытие' : 'без закрытия',
    got: isCap ? 'закрытие' : text(got),
    ok: isCap === inside,
  };
}

/**
 * Compares the whole picture with the ground truth of the section: every pixel (step 3) whose
 * neighbourhood of `margin` pixels is wholly inside or wholly outside must have a cap or not.
 */
export function gridCheck(
  rig: Rig,
  solid: (x: number, y: number) => boolean,
  margin: number,
): CheckResult {
  const scale = rig.unprojectToPlane(1, 0).distanceTo(rig.unprojectToPlane(0, 0));
  const reach = margin * scale;
  const offsets: [number, number][] = [
    [0, 0],
    [reach, 0],
    [-reach, 0],
    [0, reach],
    [0, -reach],
  ];
  let checked = 0;
  let wrong = 0;
  for (let y = 0; y < rig.height; y += 3) {
    for (let x = 0; x < rig.width; x += 3) {
      const at = rig.unprojectToPlane(x + 0.5, y + 0.5);
      const answers = offsets.map(([dx, dy]) => solid(at.x + dx, at.y + dy));
      if (answers.some((answer) => answer !== answers[0])) continue;
      checked += 1;
      if (near(rig.pixel(x, y), CAP, 8) !== answers[0]) wrong += 1;
    }
  }
  return {
    name: `сетка через 3 px, отступ от границы ${String(margin)} px`,
    x: -1,
    y: -1,
    expected: '0 расхождений',
    got: `${String(wrong)} расхождений из ${String(checked)}`,
    ok: wrong === 0 && checked > 100,
  };
}

export interface LayerSpec {
  name: string;
  index: number;
  alpha: number;
  color: Rgb;
  geometry: BufferGeometry;
  at: Vector3;
  /** Order of layers whose centres coincide: inner first. */
  rank?: number;
}

/** Adds a translucent layer made of one closed shell; returns the layer and its mesh. */
export function addLayer(rig: Rig, spec: LayerSpec): { layer: TranslucentLayer; mesh: Mesh } {
  const material = new MeshBasicMaterial({ color: rgb(spec.color), toneMapped: false });
  styleTranslucent(material, spec.alpha);
  const mesh = new Mesh(spec.geometry, material);
  mesh.position.copy(spec.at);
  assignTranslucent(mesh, spec.index);
  rig.scene.add(mesh);
  const layer: TranslucentLayer = {
    name: spec.name,
    index: spec.index,
    alpha: spec.alpha,
    rank: spec.rank ?? 0,
    center: spec.at.clone(),
    materials: [material],
  };
  rig.pipeline.translucent.push(layer);
  return { layer, mesh };
}
