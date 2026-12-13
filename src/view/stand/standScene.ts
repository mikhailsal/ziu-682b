// The scene of the stand: the built parts in one of two looks. `form`: matte materials, a raking
// key and a weak fill light that follow the camera, so a bend reads from any side. `final`: the
// materials, the environment and the sun of the finished model. With them go the reference lines
// of the drawing (road, wheel axes) and, for the plan, the cut at the section height.
import {
  AmbientLight,
  Box3,
  BufferGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  Plane,
  Scene,
  Vector3,
  type Camera,
  type Material,
  type WebGLRenderer,
} from 'three';
import { partTriangles, section, type BuiltPart, type PartGeometry } from '../../model/index';
import { makeEnvironment, skyTurn } from '../look/environment';
import { EXPOSURE, HARD_SUN, makeSunRig, prepareRenderer } from '../look/lights';
import {
  castsShadow,
  isTranslucent,
  makeDarkInside,
  makeMaterial,
  type Look,
} from '../look/materials';

/** The rear and the front wheel axis on the road, metres (front axle at X = 6025 mm). */
export const WHEEL_AXES_M = [0, 6.025] as const;

/** What the stand shows: one part or the parts of a stage, and what they stand on. */
export interface StandSubject {
  readonly parts: readonly BuiltPart[];
  /** The accepted shell behind the parts of a stage; it is not counted and not framed. */
  readonly backdrop?: BuiltPart;
}

export interface StandSceneOptions {
  /** Clip the parts above this height (mm) and draw the cut outline there. */
  readonly cutMm?: number;
  readonly lines: boolean;
  readonly look: Look;
}

export interface SunOptions {
  readonly hard?: boolean;
  readonly focus?: Box3;
}

export interface StandScene {
  readonly scene: Scene;
  /** The bounds of the parts, without the backdrop. */
  readonly bounds: Box3;
  readonly clippingPlanes: readonly Plane[];
  /** Turns the lights of the form look to the camera; called before every frame. */
  light(camera: Camera): void;
  /**
   * Turns the sun of the finished look (the direction from the model towards the sun) and the
   * bright side of the sky with it, and asks for a new shadow map. `hard` is the sun of a
   * cloudless day, with dark cast shadows; `focus` narrows the shadow map to these bounds. The
   * form look has no sun and ignores the call.
   */
  sun(direction: Vector3, options?: SunOptions): void;
  dispose(): void;
}

function segments(points: readonly number[], color: number, onTop: boolean): LineSegments {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  const material = new LineBasicMaterial({ color, depthTest: !onTop, transparent: onTop });
  const lines = new LineSegments(geometry, material);
  lines.renderOrder = onTop ? 10 : 0;
  return lines;
}

/** The road under the part along and across, and the two wheel axes standing up and lying across. */
function referenceLines(bounds: Box3): LineSegments {
  const x0 = bounds.min.x - 0.6;
  const x1 = bounds.max.x + 0.6;
  const z = Math.max(bounds.max.z, -bounds.min.z) + 0.6;
  const top = bounds.max.y + 0.3;
  const points = [x0, 0, 0, x1, 0, 0];
  for (const x of WHEEL_AXES_M) {
    points.push(x, 0, 0, x, top, 0, x, 0, -z, x, 0, z);
  }
  points.push(x0, 0, -z, x0, 0, z, x1, 0, -z, x1, 0, z);
  return segments(points, 0x56c2f5, true);
}

/** The outline of the cut of the parts by the plane Y = height, a little above it. */
function cutOutline(parts: readonly BuiltPart[], heightMm: number): LineSegments {
  const y = heightMm / 1000 + 0.002;
  const points = parts.flatMap((part) =>
    section(partTriangles(part), 'y', heightMm).flatMap(([a, b]) => [
      a[0] / 1000,
      y,
      a[2] / 1000,
      b[0] / 1000,
      y,
      b[2] / 1000,
    ]),
  );
  return segments(points, 0xff8a3d, true);
}

/** Where the two lights stand in the axes of the camera: right, up, towards the viewer. */
const KEY_FROM = [-0.9, 1, 0.55] as const;
const FILL_FROM = [1, 0.15, 0.6] as const;

/**
 * The lights of the form look follow the camera: the key rakes the part from the upper left of
 * every view and the fill is weak, so a bend of the surface reads by its shading from any side.
 */
function formLights(scene: Scene): (camera: Camera) => void {
  scene.add(new HemisphereLight(0xe8eef4, 0x3b4148, 0.55));
  scene.add(new AmbientLight(0xffffff, 0.12));
  const key = new DirectionalLight(0xffffff, 2.6);
  const fill = new DirectionalLight(0xdfe8f2, 0.55);
  scene.add(key, fill);
  return (camera) => {
    key.position.set(...KEY_FROM).applyQuaternion(camera.quaternion);
    fill.position.set(...FILL_FROM).applyQuaternion(camera.quaternion);
  };
}

function pieces(part: BuiltPart): PartGeometry[] {
  return [...part.fixed, ...(part.movable ?? []).flatMap((movable) => movable.geometry)];
}

interface Built {
  readonly meshes: Mesh[];
  readonly materials: Material[];
}

function addPieces(
  scene: Scene,
  part: BuiltPart,
  look: Look,
  planes: readonly Plane[],
  backdrop: boolean,
): Built {
  const built: Built = { meshes: [], materials: [] };
  const add = (piece: PartGeometry, material: Material): Mesh => {
    const mesh = new Mesh(piece.geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(piece.matrix);
    scene.add(mesh);
    built.meshes.push(mesh);
    built.materials.push(material);
    return mesh;
  };
  for (const piece of pieces(part)) {
    // a part cut open shows both faces; a backdrop shows a dark inside instead
    const doubleSide = !backdrop && planes.length > 0;
    const material = makeMaterial(piece.material, look, { clippingPlanes: planes, doubleSide });
    const mesh = add(piece, material);
    const translucent = isTranslucent(piece.material, look);
    mesh.renderOrder = translucent ? 5 : 0;
    mesh.castShadow = castsShadow(piece.material, look);
    mesh.receiveShadow = look === 'final' && !translucent;
    if (backdrop) add(piece, makeDarkInside(piece.geometry, piece.surface, planes));
  }
  return built;
}

/** Builds the scene; the finished look needs the renderer to filter its environment. */
export function buildStandScene(
  subject: StandSubject,
  options: StandSceneOptions,
  renderer: WebGLRenderer,
): StandScene {
  const scene = new Scene();
  const disposables: { dispose(): void }[] = [];
  const clippingPlanes =
    options.cutMm === undefined ? [] : [new Plane(new Vector3(0, -1, 0), options.cutMm / 1000)];
  const bounds = new Box3();
  for (const part of subject.parts) {
    const built = addPieces(scene, part, options.look, clippingPlanes, false);
    disposables.push(...built.materials);
    scene.updateMatrixWorld(true);
    for (const mesh of built.meshes) bounds.expandByObject(mesh);
  }
  if (subject.backdrop !== undefined) {
    disposables.push(
      ...addPieces(scene, subject.backdrop, options.look, clippingPlanes, true).materials,
    );
  }
  let light: (camera: Camera) => void = () => undefined;
  let sun: StandScene['sun'] = () => undefined;
  if (options.look === 'final') {
    prepareRenderer(renderer);
    const environment = makeEnvironment(renderer);
    scene.environment = environment.texture;
    // With only scene.environment, Three applies one intensity to every finish.
    const lit = scene.children.flatMap((child) =>
      child instanceof Mesh && child.material instanceof MeshStandardMaterial
        ? [child.material]
        : [],
    );
    for (const material of lit) material.envMap = environment.texture;
    const rig = makeSunRig(bounds);
    scene.add(...rig.objects);
    disposables.push(environment, rig);
    sun = (direction, { hard = false, focus } = {}) => {
      rig.aim(direction, focus, hard ? HARD_SUN.gain : 1);
      renderer.toneMappingExposure = EXPOSURE * (hard ? HARD_SUN.exposure : 1);
      const turn = skyTurn(direction);
      for (const material of lit) material.envMapRotation.set(0, turn, 0);
      renderer.shadowMap.needsUpdate = true;
    };
  } else {
    light = formLights(scene);
  }
  const extras: LineSegments[] = [];
  if (options.lines) extras.push(referenceLines(bounds));
  if (options.cutMm !== undefined) extras.push(cutOutline(subject.parts, options.cutMm));
  for (const extra of extras) scene.add(extra);
  return {
    scene,
    bounds,
    clippingPlanes,
    light,
    sun,
    dispose() {
      for (const item of disposables) item.dispose();
      for (const extra of extras) {
        extra.geometry.dispose();
        (extra.material as Material).dispose();
      }
      const all = [...subject.parts, ...(subject.backdrop === undefined ? [] : [subject.backdrop])];
      for (const part of all) for (const piece of pieces(part)) piece.geometry.dispose();
    },
  };
}
