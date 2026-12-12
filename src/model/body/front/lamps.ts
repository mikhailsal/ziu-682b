// The sidelight and turn lamp below either headlamp, the roof marker and the side repeater.
import { frontEnd, shellForm } from '../../../data/index';
import type { BuiltPart, PartBuilder } from '../../core/builtPart';
import { nth, type Pt } from '../../core/curve';
import type { MeshBuilder, Vec3 } from '../../core/meshBuilder';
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
import { DENSITY, type Box } from './layout';
import { FrontSurface } from './surface';

export const MARKER_LAMPS_ID = 'body.marker-lamps';

const { lamps } = frontEnd;

interface Lamp {
  readonly face: Face;
  readonly size: Pt;
  readonly proudMm: number;
  readonly amber: boolean;
  /** Viewed from the road, the outer chamber of each lower lamp is darker (1408715). */
  readonly turnSide?: 1 | -1;
}

/** The die-cast base rolls in under the lens. A separate black gasket seals it to the skin. */
function addBase(lamp: Lamp, pieces: number, meshes: PartMeshes): void {
  const { face, size } = lamp;
  const at = (depth: number, inset: number): Vec3[] =>
    section(face, depth, roundedContour(size, lamps.cornerMm, pieces, inset));
  cappedMolding(
    meshes.mesh('seal', 'rubber'),
    [at(-8, 2), at(-1, 0.5), at(3, 2)],
    face(-8, [0, 0]),
    face(3, [0, 0]),
  );
  closedRim(meshes.mesh('rim', 'steel'), [
    at(-5, 1),
    at(1, 0),
    at(10, 0.5),
    at(15, 2.5),
    at(19, 5),
    at(19, lamps.rimMm),
    at(13, lamps.rimMm + 0.7),
    at(-5, lamps.rimMm + 1),
  ]);
}

/** A shallow translucent moulding, with the retaining screws set into its two shoulders. */
function addCover(lamp: Lamp, pieces: number, meshes: PartMeshes): void {
  const { face, size, proudMm } = lamp;
  const at = (depth: number, inset: number): Vec3[] =>
    section(face, depth, roundedContour(size, lamps.cornerMm, pieces, inset));
  cappedMolding(
    lamp.amber ? meshes.mesh('repeater-lens', 'lamp-amber') : meshes.mesh('lens', 'lamp-glass'),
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

/** A grid over the inner prismatic panel, with the same rounded corners on the face and back. */
function prismRow(size: Pt, index: number, columns: number): Pt[] {
  const halfWidth = size[0] / 2 - 24;
  const halfHeight = size[1] / 2 - 13;
  const u = halfWidth * ((2 * index) / columns - 1);
  const inset = Math.max(0, Math.abs(u) - (halfWidth - 6));
  const span = halfHeight - 6 + Math.sqrt(Math.max(0, 36 - inset * inset));
  return [-span, -span * 0.78, span * 0.78, span].map((v): Pt => [u, v]);
}

/** The reflector has vertical flutes between its rounded, polished edges. */
function addPrisms(mesh: MeshBuilder, lamp: Lamp, flutes: number): void {
  const columns = 3 * flutes;
  const profile = Array.from({ length: columns + 1 }, (_, i) => prismRow(lamp.size, i, columns));
  const at = (i: number, j: number): Vec3 => {
    const flute = nth([0, 1.45, 0.9], i % 3);
    const flat = i === 0 || i === columns || j === 0 || j === 3;
    const depth = flat ? 0 : flute;
    return lamp.face(lamp.proudMm - 7 + depth, nth(nth(profile, i), j));
  };
  const rear = lamp.face(lamp.proudMm - 12, [0, 0]);
  for (let i = 0; i < columns; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      mesh.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
    }
    mesh.triangle(rear, at(i + 1, 0), at(i, 0));
    mesh.triangle(rear, at(i, 3), at(i + 1, 3));
  }
  for (let j = 0; j < 3; j += 1) {
    mesh.triangle(rear, at(0, j), at(0, j + 1));
    mesh.triangle(rear, at(columns, j + 1), at(columns, j));
  }
}

function addChambers(lamp: Lamp, meshes: PartMeshes, flutes: number): void {
  const [width, height] = lamp.size;
  for (const direction of [-1, 1]) {
    const amber = direction === lamp.turnSide;
    const offset = (-direction * (width / 2 - 24)) / 2;
    const mesh = amber ? meshes.mesh('turn-prisms', 'lamp-amber') : meshes.mesh('prisms', 'lamp');
    const face: Face = (d, [u, v]) => lamp.face(d, [u + offset, v]);
    const size: Pt = [width / 2 + 23, height];
    if (flutes > 0) {
      addPrisms(mesh, { ...lamp, face, size }, flutes);
    } else {
      const w = width / 4 - 12.5;
      const h = height / 2 - 15;
      const outline: Pt[] = [
        [-w, -h],
        [w, -h],
        [w, h],
        [-w, h],
      ];
      const depth = lamp.proudMm - 7;
      cappedMolding(
        mesh,
        [section(face, depth, outline)],
        face(depth - 4, [0, 0]),
        face(depth + 1, [0, 0]),
      );
    }
  }
}

function addMobileLamp(lamp: Lamp, meshes: PartMeshes): void {
  const { face, size, proudMm, amber } = lamp;
  const at = (depth: number, inset: number): Vec3[] =>
    section(face, depth, roundedContour(size, lamps.cornerMm, 1, inset));
  cappedMolding(
    meshes.mesh('rim', 'steel'),
    [at(-6, 0), at(19, 5)],
    face(-6, [0, 0]),
    face(19, [0, 0]),
  );
  cappedMolding(
    amber ? meshes.mesh('repeater-lens', 'lamp-amber') : meshes.mesh('lens', 'lamp-glass'),
    [at(proudMm - 14, 6), at(proudMm - 6, 7), at(proudMm - 2, 14)],
    face(proudMm - 14, [0, 0]),
    face(proudMm, [0, 0]),
  );
  if (lamp.turnSide !== undefined) addChambers(lamp, meshes, 0);
  else if (!amber) {
    cappedMolding(
      meshes.mesh('prisms', 'lamp'),
      [at(proudMm - 7, 14)],
      face(proudMm - 11, [0, 0]),
      face(proudMm - 6, [0, 0]),
    );
  }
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

/** Place the lamp on the skin at the midpoint of its outline in the front view. */
function onFront(surface: FrontSurface, side: 1 | -1, box: Box, proudMm: number): Lamp {
  const y = middle(box.y);
  let [low, high] = [0, surface.halfSpan];
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    if (surface.wall(mid, y)[2] >= middle(box.z)) high = mid;
    else low = mid;
  }
  const run = (side * (low + high)) / 2;
  return {
    face: fittingFace(surface.wall(run, y), surface.normal(run, y)),
    size: [box.z[1] - box.z[0], box.y[1] - box.y[0]],
    proudMm,
    amber: false,
    ...(box === lamps.side ? { turnSide: side } : {}),
  };
}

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
    amber: true,
  };
}

export const buildMarkerLamps: PartBuilder = (quality): BuiltPart => {
  const surface = new FrontSurface();
  const meshes = new PartMeshes();
  const pieces = Math.max(2, DENSITY[quality].corner / 2 - 1);
  for (const side of [1, -1] as const) {
    const fixtures = [
      onFront(surface, side, lamps.side, lamps.side.proudMm),
      onFront(surface, side, lamps.marker, lamps.marker.proudMm),
      onSide(surface, side),
    ];
    for (const lamp of fixtures) {
      if (quality === 'mobile') {
        addMobileLamp(lamp, meshes);
        continue;
      }
      addBase(lamp, pieces, meshes);
      addCover(lamp, pieces, meshes);
      if (lamp.turnSide !== undefined) addChambers(lamp, meshes, pieces + 1);
      else if (!lamp.amber) addPrisms(meshes.mesh('prisms', 'lamp'), lamp, 2 * pieces + 2);
    }
  }
  return { id: MARKER_LAMPS_ID, layer: 'equipment', fixed: meshes.build() };
};
