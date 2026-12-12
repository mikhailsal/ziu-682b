// Off-axis pinhole in source pixels. Keep the principal point of the scan when an image is
// enlarged, clipped, or rendered with a margin for barrel distortion.
import { PerspectiveCamera, Vector3 } from 'three';
import { frontPhotoMarks, type Vec3 } from '../../../model/index';
import { CHECKS, MARKS, type Plate } from './plates';

export function plateCamera(plate: Plate, margin = 1): PerspectiveCamera {
  const { width, height, pose } = plate;
  const [theta, elev, roll, px, py, depth, f, cx, cy] = pose;
  const fy = f * (plate.vertical ?? 1);
  const ct = Math.cos(theta),
    st = Math.sin(theta),
    ce = Math.cos(elev),
    se = Math.sin(elev);
  const u = new Vector3(st, 0, -ct);
  const v = new Vector3(se * ct, -ce, se * st);
  const right = u.clone().multiplyScalar(Math.cos(roll)).addScaledVector(v, -Math.sin(roll));
  const down = v.clone().multiplyScalar(Math.cos(roll)).addScaledVector(u, Math.sin(roll));
  const forward = new Vector3(-ct * ce, -se, -st * ce);
  const origin = new Vector3(8307, 1476, 0);
  const position = origin
    .addScaledVector(right, (-(px - cx) * depth) / f)
    .addScaledVector(down, (-(py - cy) * depth) / fy)
    .addScaledVector(forward, -depth);
  const w = width * margin,
    h = height * margin;
  // Set the depth range from the distance to the nose. With a fixed 4 cm
  // near plane the distant scans (441163, 99890) lose millimetres of depth
  // precision and the rubber flickers through the rim at high magnification.
  const near = (depth * 0.001) / 4;
  const camera = new PerspectiveCamera((360 / Math.PI) * Math.atan(h / (2 * fy)), w / h, near, 230);
  camera.setViewOffset(w, h, width / 2 - cx, height / 2 - cy, w, h);
  // setViewOffset restores the frame's aspect. Apply the scan pixel ratio afterwards.
  camera.aspect = (w * fy) / (h * f);
  camera.updateProjectionMatrix();
  camera.matrix.makeBasis(right, down.negate(), forward.negate());
  camera.matrix.setPosition(position.multiplyScalar(0.001));
  camera.matrix.decompose(camera.position, camera.quaternion, camera.scale);
  camera.updateMatrixWorld(true);
  return camera;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Forward lens map in the original image plane, identical for the mesh and the diagnostic dots. */
export function radial(plate: Plate, x: number, y: number, k: number): Point {
  const dx = x - plate.pose[7],
    dy = y - plate.pose[8];
  const r2 = (4 * (dx * dx + dy * dy)) / (plate.width ** 2 + plate.height ** 2);
  return { x: x + k * r2 * dx, y: y + k * r2 * dy };
}

export function project(plate: Plate, camera: PerspectiveCamera, mm: Vec3, k: number): Point {
  const p = new Vector3(...mm).multiplyScalar(0.001).project(camera);
  return radial(plate, ((p.x + 1) * plate.width) / 2, ((1 - p.y) * plate.height) / 2, k);
}

export interface Match {
  readonly key: string;
  readonly observed: Point;
  readonly projected: Point;
  readonly distance: number;
  readonly check: boolean;
}

let cached: ReturnType<typeof frontPhotoMarks> | undefined;
function landmarks() {
  return (cached ??= frontPhotoMarks());
}

// Retain the model's full extent even when the bumper or a lamp is missing from the scan.
export function frontExtents(plate: Plate): Point[] {
  const camera = plateCamera(plate);
  return Object.values(landmarks()).map((p) => project(plate, camera, p, plate.pose[9]));
}

export function compare(plate: Plate, k = plate.pose[9]): Match[] {
  const camera = plateCamera(plate);
  const values = plate.pixels.flat();
  const result: Match[] = [];
  MARKS.forEach((key, i) => {
    const x = values[2 * i],
      y = values[2 * i + 1];
    if (typeof x !== 'number' || typeof y !== 'number') return;
    const projected = project(plate, camera, landmarks()[key], k);
    const distance = Math.hypot(projected.x - x, projected.y - y);
    result.push({ key, observed: { x, y }, projected, distance, check: CHECKS.has(key) });
  });
  return result;
}

export function rms(rows: readonly Match[]): number {
  return Math.sqrt(rows.reduce((sum, m) => sum + m.distance ** 2, 0) / rows.length);
}
