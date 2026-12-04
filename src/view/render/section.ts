// Section cut: a clipping plane with caps closed through the stencil buffer (plan, section 7.4,
// ENG 19). Every closed body in the cut channel is drawn twice into the stencil: back faces add one,
// front faces subtract one (increment/decrement with wrap, not parity), so tubes that overlap at a
// joint still count as inside. A quad on the plane is drawn only where the stencil is not zero.
//
// Needs a stencil buffer: WebGLRenderer({ stencil: true }) and render targets with
// stencilBuffer: true (three has had it off by default since r163). The camera must be on the
// removed side of the plane; the plane keeps the points with a non-negative distance.
import {
  AlwaysStencilFunc,
  BackSide,
  DecrementWrapStencilOp,
  DoubleSide,
  FrontSide,
  IncrementWrapStencilOp,
  InvertStencilOp,
  Mesh,
  MeshBasicMaterial,
  NotEqualStencilFunc,
  PlaneGeometry,
  Plane,
  ReplaceStencilOp,
  Scene,
  Vector3,
} from 'three';
import type {
  Camera,
  ColorRepresentation,
  MeshBasicMaterialParameters,
  StencilOp,
  WebGLRenderer,
} from 'three';
import { CHANNEL_CUT, maskOf, applyChannels } from './layers';

function stencilMaterial(
  side: typeof BackSide | typeof FrontSide,
  op: StencilOp,
): MeshBasicMaterial {
  return new MeshBasicMaterial({
    side,
    colorWrite: false,
    depthWrite: false,
    depthTest: false,
    stencilWrite: true,
    stencilFunc: AlwaysStencilFunc,
    stencilFail: op,
    stencilZFail: op,
    stencilZPass: op,
  });
}

const FORWARD = new Vector3(0, 0, 1);

/** How the stencil counts: wrap is increment/decrement (needed); parity only exists as a control. */
export type Counting = 'wrap' | 'parity';

/** A cap material: drawn where the stencil is not zero, and clears the stencil where it draws. */
export function createCapMaterial(parameters: MeshBasicMaterialParameters): MeshBasicMaterial {
  return new MeshBasicMaterial({
    side: DoubleSide,
    toneMapped: false,
    ...parameters,
    stencilWrite: true,
    stencilRef: 0,
    stencilFunc: NotEqualStencilFunc,
    stencilFail: ReplaceStencilOp,
    stencilZFail: ReplaceStencilOp,
    stencilZPass: ReplaceStencilOp,
  });
}

export class SectionCut {
  /** Keeps the points with a non-negative distance; also given to the renderer as the clipping plane. */
  readonly plane = new Plane(new Vector3(0, 0, 1), 0);
  readonly backFaces: MeshBasicMaterial;
  readonly frontFaces: MeshBasicMaterial;
  readonly capMaterial: MeshBasicMaterial;
  private readonly cap: Mesh;
  private readonly capScene = new Scene();

  constructor(capColor: ColorRepresentation, counting: Counting = 'wrap', capSize = 100) {
    const [up, down] =
      counting === 'wrap'
        ? [IncrementWrapStencilOp, DecrementWrapStencilOp]
        : [InvertStencilOp, InvertStencilOp];
    this.backFaces = stencilMaterial(BackSide, up);
    this.frontFaces = stencilMaterial(FrontSide, down);
    this.capMaterial = createCapMaterial({ color: capColor });
    this.cap = new Mesh(new PlaneGeometry(1, 1), this.capMaterial);
    this.cap.scale.setScalar(capSize);
    this.cap.frustumCulled = false;
    this.capScene.add(this.cap);
    this.setPlane(this.plane.normal, this.plane.constant);
  }

  /** Moves the plane; the cap quad follows it. */
  setPlane(normal: Vector3, constant: number): void {
    const length = normal.length();
    this.plane.set(normal.clone().divideScalar(length), constant / length);
    this.plane.coplanarPoint(this.cap.position);
    this.cap.quaternion.setFromUnitVectors(FORWARD, this.plane.normal);
    this.cap.updateMatrixWorld(true);
  }

  /** Stencil passes of the closed bodies of the cut channel, then the cap quad. */
  render(renderer: WebGLRenderer, scene: Scene, camera: Camera): void {
    this.drawCap(renderer, scene, camera, maskOf(CHANNEL_CUT), this.capMaterial);
  }

  /**
   * Counts the closed bodies of a scene (those whose channel is in the mask) into the stencil and
   * draws the cap quad with a material where the count is not zero. The caller sets the target.
   */
  drawCap(
    renderer: WebGLRenderer,
    bodies: Scene,
    camera: Camera,
    bodiesMask: number,
    material: MeshBasicMaterial,
  ): void {
    const clipping = renderer.clippingPlanes;
    const mask = camera.layers.mask;
    applyChannels(camera, bodiesMask);
    bodies.overrideMaterial = this.backFaces;
    renderer.render(bodies, camera);
    bodies.overrideMaterial = this.frontFaces;
    renderer.render(bodies, camera);
    bodies.overrideMaterial = null;
    // the cap lies on the plane: clipping it by that plane would cut it away
    renderer.clippingPlanes = [];
    this.cap.material = material;
    // the cap quad and the mask meshes live in the default channel 0
    applyChannels(camera, maskOf(0));
    renderer.render(this.capScene, camera);
    renderer.clippingPlanes = clipping;
    camera.layers.mask = mask;
  }

  dispose(): void {
    this.backFaces.dispose();
    this.frontFaces.dispose();
    this.capMaterial.dispose();
    this.cap.geometry.dispose();
  }
}
