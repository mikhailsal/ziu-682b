// The scene of the stand: one built part with matte materials, a raking key and a weak fill light, the
// reference lines of the drawing (road, wheel axes) and, for the plan, the cut at the section height.
import {
  AmbientLight,
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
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
} from 'three';
import { partTriangles, section, type BuiltPart, type MaterialId } from '../../model/index';

/** Shades of the materials the model names; matte and neutral, so the form reads by its light. */
const SHADES: Readonly<Record<MaterialId, readonly [number, number, number]>> = {
  reference: [0xc9ccd0, 0.82, 0],
  paint: [0xd8c79a, 0.55, 0],
  'paint-dark': [0x8c2a24, 0.55, 0],
  steel: [0x9aa2aa, 0.45, 0.6],
  aluminium: [0xc0c6cc, 0.4, 0.7],
  rubber: [0x202224, 0.9, 0],
  glass: [0x4a5660, 0.1, 0],
  plywood: [0xa07850, 0.8, 0],
  plastic: [0x7a7f85, 0.7, 0],
  fabric: [0x5a4a40, 0.95, 0],
  lamp: [0xf2eee0, 0.3, 0],
};

/** The rear and the front wheel axis on the road, metres (front axle at X = 6025 mm). */
export const WHEEL_AXES_M = [0, 6.025] as const;

export interface StandSceneOptions {
  /** Clip the part above this height (mm) and draw the cut outline there. */
  readonly cutMm?: number;
  readonly lines: boolean;
}

export interface StandScene {
  readonly scene: Scene;
  readonly bounds: Box3;
  readonly clippingPlanes: readonly Plane[];
  /** Turns the lights to the camera; called before every frame. */
  light(camera: Camera): void;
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

/** The outline of the cut of the part by the plane Y = height, a little above it. */
function cutOutline(part: BuiltPart, heightMm: number): LineSegments {
  const points = section(partTriangles(part), 'y', heightMm).flatMap(([a, b]) => [
    a[0] / 1000,
    heightMm / 1000 + 0.002,
    a[2] / 1000,
    b[0] / 1000,
    heightMm / 1000 + 0.002,
    b[2] / 1000,
  ]);
  return segments(points, 0xff8a3d, true);
}

/** Where the two lights stand in the axes of the camera: right, up, towards the viewer. */
const KEY_FROM = [-0.9, 1, 0.55] as const;
const FILL_FROM = [1, 0.15, 0.6] as const;

/**
 * The lights follow the camera: the key rakes the part from the upper left of every view and the
 * fill is weak, so a bend of the surface reads by its shading from any side.
 */
function lights(scene: Scene): (camera: Camera) => void {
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

export function buildStandScene(part: BuiltPart, options: StandSceneOptions): StandScene {
  const scene = new Scene();
  const materials: Material[] = [];
  const clippingPlanes =
    options.cutMm === undefined ? [] : [new Plane(new Vector3(0, -1, 0), options.cutMm / 1000)];
  for (const piece of [...part.fixed, ...(part.movable ?? []).flatMap((m) => m.geometry)]) {
    const [color, roughness, metalness] = SHADES[piece.material];
    const material = new MeshStandardMaterial({
      color: new Color(color),
      roughness,
      metalness,
      side: clippingPlanes.length > 0 ? DoubleSide : FrontSide,
      clippingPlanes,
    });
    materials.push(material);
    const mesh = new Mesh(piece.geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(piece.matrix);
    scene.add(mesh);
  }
  scene.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(scene);
  const light = lights(scene);
  const extras: LineSegments[] = [];
  if (options.lines) extras.push(referenceLines(bounds));
  if (options.cutMm !== undefined) extras.push(cutOutline(part, options.cutMm));
  for (const extra of extras) scene.add(extra);
  return {
    scene,
    bounds,
    clippingPlanes,
    light,
    dispose() {
      for (const material of materials) material.dispose();
      for (const extra of extras) {
        extra.geometry.dispose();
        (extra.material as Material).dispose();
      }
      for (const piece of part.fixed) piece.geometry.dispose();
    },
  };
}
