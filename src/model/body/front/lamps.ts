// The sidelight and turn lamp below either headlamp, the roof marker and the side repeater.
import { frontEnd, shellForm } from '../../../data/index';
import type { BuiltPart, PartBuilder } from '../../core/builtPart';
import { nth, type Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { circle, unit } from '../../core/sweep';
import {
  cappedMolding,
  closedRim,
  type Face,
  fittingFace,
  roundedContour,
  section,
  slottedScrew,
} from './fittings';
import { DENSITY } from './layout';
import { addLowerLamp } from './lowerLamp';
import { addRoofMarker } from './roofMarker';
import { FrontSurface } from './surface';

export const MARKER_LAMPS_ID = 'body.marker-lamps';

const { lamps } = frontEnd;

interface Lamp {
  readonly face: Face;
  readonly size: Pt;
  readonly proudMm: number;
  /** A flat foot must reach the curved shoulder even at its outer corners. */
  readonly seatMm: number;
}

/** Fig. 142 has long edges bowed out slightly, not the straight edges of the roof marker. */
function repeaterContour(size: Pt, pieces: number, inset: number): Pt[] {
  const outline = roundedContour(size, lamps.cornerMm, pieces, inset);
  return outline.flatMap((p, i) => {
    const q = nth(outline, (i + 1) % outline.length);
    const steps = Math.abs(q[0] - p[0]) > size[0] / 2 ? 4 : 1;
    return Array.from({ length: steps }, (_, n): Pt => {
      const u = p[0] + ((q[0] - p[0]) * n) / steps;
      const v = p[1] + ((q[1] - p[1]) * n) / steps;
      const bow = 3 * Math.max(0, 1 - ((2 * u) / size[0]) ** 2);
      return [u, v + Math.sign(v) * bow];
    });
  });
}

/** The die-cast base rolls in under the lens. A separate black gasket seals it to the skin. */
function addBase(lamp: Lamp, pieces: number, meshes: PartMeshes): void {
  const { face, size } = lamp;
  const back = -lamp.seatMm;
  const at = (depth: number, inset: number): Vec3[] =>
    section(face, depth, repeaterContour(size, pieces, inset));
  cappedMolding(
    meshes.mesh('seal', 'rubber'),
    [at(back, 2), at(-1, 0.5), at(3, 2)],
    face(back, [0, 0]),
    face(3, [0, 0]),
  );
  const lip = lamp.proudMm - 11;
  closedRim(meshes.mesh('rim', 'steel'), [
    at(-5, 1),
    at(1, 0),
    at(lip - 9, 0.5),
    at(lip - 4, 2.5),
    at(lip, 5),
    at(lip, lamps.rimMm),
    at(lip - 6, lamps.rimMm + 0.7),
    at(-5, lamps.rimMm + 1),
  ]);
}

/** A shallow translucent moulding, with the retaining screws set into its two shoulders. */
function addCover(lamp: Lamp, pieces: number, meshes: PartMeshes): void {
  const { face, size, proudMm } = lamp;
  const at = (depth: number, inset: number): Vec3[] =>
    section(face, depth, repeaterContour(size, pieces, inset));
  cappedMolding(
    meshes.mesh('repeater-lens', 'lamp-amber'),
    [
      at(proudMm - 16, 7.4),
      at(proudMm - 12, 5.3),
      at(proudMm - 6, 7),
      at(proudMm - 2.5, 12),
      at(proudMm - 1, 17),
    ],
    face(proudMm - 16, [0, 0]),
    face(proudMm, [0, 0]),
  );
  for (const end of [-1, 1]) {
    const u = end * (size[0] / 2 - 12);
    const shoulder: Face = (depth, [x, y]) => face(depth - end * x * 0.57, [u + x, y]);
    slottedScrew(meshes.mesh('screws', 'steel'), shoulder, proudMm - 1.8, 3.6);
  }
}

function addMobileLamp(lamp: Lamp, meshes: PartMeshes): void {
  const { face, size, proudMm } = lamp;
  const at = (depth: number, inset: number): Vec3[] =>
    section(face, depth, roundedContour(size, lamps.cornerMm, 1, inset));
  const lip = proudMm - 11;
  const back = -lamp.seatMm;
  cappedMolding(
    meshes.mesh('rim', 'steel'),
    [at(back, 0), at(lip, 5)],
    face(back, [0, 0]),
    face(lip, [0, 0]),
  );
  cappedMolding(
    meshes.mesh('repeater-lens', 'lamp-amber'),
    [at(proudMm - 14, 6), at(proudMm - 6, 7), at(proudMm - 2, 14)],
    face(proudMm - 14, [0, 0]),
    face(proudMm, [0, 0]),
  );
  for (const end of [-1, 1]) {
    const u = end * (size[0] / 2 - 12);
    const shoulder: Face = (depth, [x, y]) => face(depth - end * x * 0.57, [u + x, y]);
    cappedMolding(
      meshes.mesh('screws', 'steel'),
      [section(shoulder, proudMm - 3.15, circle(3.4, 6))],
      shoulder(proudMm - 5, [0, 0]),
      shoulder(proudMm - 1.5, [0, 0]),
    );
  }
}

const middle = ([from, to]: readonly [number, number]): number => (from + to) / 2;

/** The repeater is behind the cap, on the side skin with the same transverse lean as the seam. */
function onSide(surface: FrontSurface, side: 1 | -1): Lamp {
  const { x, y, proudMm } = lamps.repeater;
  const seam = surface.runAtX(shellForm.front.xMm - shellForm.capSeamMm);
  const height = middle(y);
  const [, , z] = surface.wall(seam, height);
  const [, , above] = surface.wall(seam, y[1]);
  const [, , below] = surface.wall(seam, y[0]);
  const [, rise, lean] = unit([0, y[1] - y[0], above - below]);
  return {
    face: fittingFace([middle(x), height, side * z], [0, -lean, side * rise]),
    size: [x[1] - x[0], y[1] - y[0]],
    proudMm,
    seatMm: 8,
  };
}

export const buildMarkerLamps: PartBuilder = (quality): BuiltPart => {
  const surface = new FrontSurface();
  const meshes = new PartMeshes();
  const pieces = Math.max(2, DENSITY[quality].corner / 2 - 1);
  for (const side of [1, -1] as const) {
    addRoofMarker(surface, side, meshes, quality === 'mobile' ? 1 : pieces);
    addLowerLamp(surface, side, meshes, quality === 'mobile' ? 1 : pieces);
    const lamp = onSide(surface, side);
    if (quality === 'mobile') addMobileLamp(lamp, meshes);
    else {
      addBase(lamp, pieces, meshes);
      addCover(lamp, pieces, meshes);
    }
  }
  return { id: MARKER_LAMPS_ID, layer: 'equipment', fixed: meshes.build() };
};
