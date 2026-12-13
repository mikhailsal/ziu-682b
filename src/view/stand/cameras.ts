// Cameras of the stand: a turntable orbit (azimuth and elevation around the part) and the presets
// that put it into the views of drawing [Ч] with the same left and right as the drawing shows.
import { Box3, OrthographicCamera, PerspectiveCamera, Vector3, type Camera } from 'three';
import type { ViewPreset } from './options';

const DEG = Math.PI / 180;

/**
 * The eye-level camera of the three-quarter views: a person standing EYE.cornerM metres from the
 * nearest corner of the body with a normal lens, looking at the body EYE.aimM above the road.
 */
export const EYE = {
  heightM: 1.65,
  cornerM: 10,
  offAxisDeg: 37,
  fovDeg: 28,
  aimM: 1.4,
} as const;

/** Azimuth 0 looks at the door (right) side from +Z, 90° at the front from +X; elevation from the road. */
export interface Orbit {
  readonly azimuth: number;
  readonly elevation: number;
}

export interface Preset extends Orbit {
  readonly ortho: boolean;
  /** Clip the model above the section height of the plan curve and draw the cut. */
  readonly cut: boolean;
  /** A camera at a person's eye level near the body, as the photographs are taken (eyeCamera). */
  readonly eye: boolean;
}

const view = (azimuth: number, elevation: number, ortho = true, cut = false): Preset => ({
  azimuth: azimuth * DEG,
  elevation: elevation * DEG,
  ortho,
  cut,
  eye: false,
});

/** The eye-level view whose line from the body to the camera is offAxis degrees off the +X axis. */
const eyeView = (offAxis: number, front: boolean): Preset => ({
  azimuth: (front ? 90 - offAxis : -90 - offAxis) * DEG,
  elevation: 0,
  ortho: false,
  cut: false,
  eye: true,
});

/**
 * The drawing's own orientation: on the side view the front is on the right, on the front view the
 * vehicle's right side is on the left of the picture, on the rear view on the right, on the plan
 * the front is on the right and the right side at the bottom.
 */
export const PRESETS: Readonly<Record<ViewPreset, Preset>> = {
  'side-right': view(0, 0),
  front: view(90, 0),
  rear: view(-90, 0),
  plan: view(0, 90, true, true),
  left: view(180, 0),
  top: view(0, 90),
  // as the sample photographs are taken: from eye level, 37 degrees off the long axis
  'front-right': eyeView(EYE.offAxisDeg, true),
  'rear-left': eyeView(EYE.offAxisDeg, false),
};

/** The free orbit when no preset is given. */
export const FREE_ORBIT: Orbit = { azimuth: 35 * DEG, elevation: 14 * DEG };

export interface Basis {
  /** From the target towards the camera. */
  readonly back: Vector3;
  readonly up: Vector3;
  readonly right: Vector3;
}

/** The camera axes of an orbit; the up vector stays defined straight above the part. */
export function orbitBasis({ azimuth, elevation }: Orbit): Basis {
  const back = new Vector3(
    Math.cos(elevation) * Math.sin(azimuth),
    Math.sin(elevation),
    Math.cos(elevation) * Math.cos(azimuth),
  );
  const up = new Vector3(
    -Math.sin(elevation) * Math.sin(azimuth),
    Math.cos(elevation),
    -Math.sin(elevation) * Math.cos(azimuth),
  );
  const right = new Vector3().crossVectors(up, back);
  return { back, up, right };
}

export function clampElevation(elevation: number): number {
  return Math.min(90 * DEG, Math.max(-20 * DEG, elevation));
}

/** Translate the camera and its pivot together. At the pivot depth a point
 * follows the pointer by exactly the drag in CSS pixels, in either projection. */
export function panOffset(
  camera: Camera,
  pivot: Vector3,
  size: { width: number; height: number },
  dx: number,
  dy: number,
): Vector3 {
  camera.updateMatrixWorld(true);
  const screen = pivot.clone().project(camera);
  screen.x -= (2 * dx) / size.width;
  screen.y += (2 * dy) / size.height;
  return screen.unproject(camera).sub(pivot);
}

/** A rectangle of the view in camera axes, metres: what an orthographic camera shows. */
export interface Frame {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** The camera-axis extent of a box with a margin, widened to the aspect of the canvas. */
export function fitFrame(bounds: Box3, basis: Basis, aspect: number, margin = 0.06): Frame {
  const centre = bounds.getCenter(new Vector3());
  let halfW = 0;
  let halfH = 0;
  for (let i = 0; i < 8; i += 1) {
    const corner = new Vector3(
      i & 1 ? bounds.max.x : bounds.min.x,
      i & 2 ? bounds.max.y : bounds.min.y,
      i & 4 ? bounds.max.z : bounds.min.z,
    ).sub(centre);
    halfW = Math.max(halfW, Math.abs(corner.dot(basis.right)));
    halfH = Math.max(halfH, Math.abs(corner.dot(basis.up)));
  }
  halfW *= 1 + margin;
  halfH *= 1 + margin;
  if (halfW / halfH < aspect) halfW = halfH * aspect;
  else halfH = halfW / aspect;
  const cx = centre.dot(basis.right);
  const cy = centre.dot(basis.up);
  return { left: cx - halfW, right: cx + halfW, top: cy + halfH, bottom: cy - halfH };
}

/** A frame of a fixed scale centred on the box: millimetres per pixel of the canvas. */
export function scaleFrame(
  bounds: Box3,
  basis: Basis,
  size: { readonly width: number; readonly height: number },
  mmPerPx: number,
): Frame {
  const centre = bounds.getCenter(new Vector3());
  const halfW = (size.width * mmPerPx) / 2000;
  const halfH = (size.height * mmPerPx) / 2000;
  const cx = centre.dot(basis.right);
  const cy = centre.dot(basis.up);
  return { left: cx - halfW, right: cx + halfW, top: cy + halfH, bottom: cy - halfH };
}

const FAR_M = 60;

/** An orthographic camera looking along the basis; the frame is given in camera axes. */
export function orthoCamera(basis: Basis, frame: Frame): OrthographicCamera {
  const camera = new OrthographicCamera(
    frame.left,
    frame.right,
    frame.top,
    frame.bottom,
    0.1,
    FAR_M * 2,
  );
  camera.position.copy(basis.back).multiplyScalar(FAR_M);
  camera.up.copy(basis.up);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  return camera;
}

/** A perspective camera on the orbit around the centre of the box, far enough to show it whole. */
export function perspectiveCamera(bounds: Box3, basis: Basis, aspect: number, zoom = 1) {
  const camera = new PerspectiveCamera(34, aspect, 0.1, 200);
  const centre = bounds.getCenter(new Vector3());
  const place = (distance: number): void => {
    camera.position.copy(centre).addScaledVector(basis.back, distance);
    camera.up.copy(basis.up);
    camera.lookAt(centre);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
  };
  // the distance at which the projected corners of the box just fill 88 % of the frame
  let distance = bounds.getSize(new Vector3()).length();
  for (let pass = 0; pass < 6; pass += 1) {
    place(distance);
    let reach = 0;
    for (let i = 0; i < 8; i += 1) {
      const corner = new Vector3(
        i & 1 ? bounds.max.x : bounds.min.x,
        i & 2 ? bounds.max.y : bounds.min.y,
        i & 4 ? bounds.max.z : bounds.min.z,
      ).project(camera);
      reach = Math.max(reach, Math.abs(corner.x), Math.abs(corner.y));
    }
    distance *= 0.5 + (0.5 * reach) / 0.88;
  }
  place(distance * zoom);
  return camera;
}

/**
 * The eye-level camera of an orbit's azimuth: it stands EYE.cornerM (times zoom) from the nearest
 * corner of the box along the azimuth, EYE.heightM above the road, and turns to the middle of the
 * box's horizontal span at EYE.aimM above the road.
 */
export function eyeCamera(bounds: Box3, azimuth: number, aspect: number, zoom = 1) {
  const camera = new PerspectiveCamera(EYE.fovDeg, aspect, 0.1, 200);
  const dx = Math.sin(azimuth);
  const dz = Math.cos(azimuth);
  const cornerX = dx >= 0 ? bounds.max.x : bounds.min.x;
  const cornerZ = dz >= 0 ? bounds.max.z : bounds.min.z;
  const distance = EYE.cornerM * zoom;
  camera.position.set(cornerX + dx * distance, EYE.heightM, cornerZ + dz * distance);
  // the bearings of the box's corners seen from the camera, relative to the line to its centre
  const centre = bounds.getCenter(new Vector3());
  const toCentre = Math.atan2(centre.z - camera.position.z, centre.x - camera.position.x);
  let low = Infinity;
  let high = -Infinity;
  for (const x of [bounds.min.x, bounds.max.x])
    for (const z of [bounds.min.z, bounds.max.z]) {
      const bearing = Math.atan2(z - camera.position.z, x - camera.position.x) - toCentre;
      const wrapped = Math.atan2(Math.sin(bearing), Math.cos(bearing));
      low = Math.min(low, wrapped);
      high = Math.max(high, wrapped);
    }
  const aim = toCentre + (low + high) / 2;
  const reach = Math.hypot(centre.x - camera.position.x, centre.z - camera.position.z);
  camera.up.set(0, 1, 0);
  camera.lookAt(
    camera.position.x + Math.cos(aim) * reach,
    EYE.aimM,
    camera.position.z + Math.sin(aim) * reach,
  );
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  return camera;
}
