// Lower front lamp: one two-filament bulb behind a single cover, [К] pp. 163, 165, fig. 140.
import { frontEnd } from '../../../data/index';
import { nth, type Pt } from '../../core/curve';
import type { MeshBuilder, Vec3 } from '../../core/meshBuilder';
import type { PartMeshes } from '../../core/partMeshes';
import { add, revolve, unit } from '../../core/sweep';
import {
  cappedMolding,
  closedRim,
  fittingFace,
  join,
  joinSections,
  roundedContour,
  section,
  slottedScrew,
  type Face,
} from './fittings';
import type { FrontSurface } from './surface';

const { side: box } = frontEnd.lamps;
const middle = ([a, b]: readonly [number, number]): number => (a + b) / 2;

/** The flat face is parallel to the front. Anchor its plane at the inner edge of the wall. */
export function lowerLampFrame(surface: FrontSurface, side: 1 | -1) {
  const y = middle(box.y);
  const z = side * middle(box.z);
  const inner = surface.wall(...surface.fromFrontView(side * box.z[0], y));
  const normal: Vec3 = [1, 0, 0];
  const face = fittingFace([inner[0], y, z], normal);
  const size: Pt = [box.z[1] - box.z[0], box.y[1] - box.y[0]];
  return { face, size, normal };
}

function addBulb(frame: ReturnType<typeof lowerLampFrame>, meshes: PartMeshes, pieces: number) {
  const { face, normal } = frame;
  const centre = face(22, [0, 0]);
  const along = unit(add(face(22, [1, 0]), centre, -1));
  const axis = { origin: centre, along, side: normal };
  revolve(
    meshes.mesh('lower-holder', 'steel'),
    [
      [-55, 0],
      [-55, 8],
      [-27, 8],
      [-27, 0],
    ],
    axis,
    pieces * 4,
  );
  revolve(
    meshes.mesh('lower-bulb', 'lamp'),
    [
      [-27, 0],
      [-27, 6],
      [-20, 7],
      [-8, 12],
      [0, 13],
      [8, 10],
      [12, 0],
    ],
    axis,
    pieces * 4,
  );
}

type OutlineAt = (depth: number, widthInset: number, heightInset: number) => Vec3[];

/** A closed glass shell: the inner surface returns to the open rear, around the bulb. */
function addLens(mesh: MeshBuilder, face: Face, at: OutlineAt, pieces: number): void {
  // The ends in the section are upright for about two thirds of the depth.
  // Only the last third slopes into the broad flat face of the cover.
  const outer = [
    at(4, 10, 3),
    at(31, 11, 4),
    at(34, 12, 5),
    at(box.proudMm - 2, 22, 7),
    at(box.proudMm, 25, 9),
  ];
  if (pieces === 1) {
    cappedMolding(
      mesh,
      [nth(outer, 0), nth(outer, 1), nth(outer, 4)],
      face(4, [0, 0]),
      face(box.proudMm, [0, 0]),
    );
    return;
  }
  const inner = [at(4, 13, 6), at(32, 14, 7), at(box.proudMm - 5, 25, 11)];
  joinSections(mesh, outer);
  for (let i = inner.length - 1; i > 0; i -= 1) join(mesh, nth(inner, i), nth(inner, i - 1));
  join(mesh, nth(inner, 0), nth(outer, 0));
  const front = nth(outer, outer.length - 1);
  const back = nth(inner, inner.length - 1);
  for (let i = 0; i < front.length; i += 1) {
    const j = (i + 1) % front.length;
    mesh.triangle(face(box.proudMm, [0, 0]), nth(front, i), nth(front, j));
    mesh.triangle(face(box.proudMm - 5, [0, 0]), nth(back, j), nth(back, i));
  }
}

/** Raised optical flutes sit inside the common glass, ahead of the single bulb. */
function addFlutes(mesh: MeshBuilder, face: Face, size: Pt): void {
  const width = size[0] - 52;
  const height = size[1] - 22;
  const count = 18;
  const at = (i: number, v: number): Vec3 =>
    face(box.proudMm - 7 + (i % 2) * 0.8, [width * (i / count - 0.5), v]);
  const rear = face(box.proudMm - 9, [0, 0]);
  for (let i = 0; i < count; i += 1) {
    mesh.quad(at(i, -height / 2), at(i + 1, -height / 2), at(i + 1, height / 2), at(i, height / 2));
    mesh.triangle(rear, at(i + 1, -height / 2), at(i, -height / 2));
    mesh.triangle(rear, at(i, height / 2), at(i + 1, height / 2));
  }
  mesh.triangle(rear, at(0, -height / 2), at(0, height / 2));
  mesh.triangle(rear, at(count, height / 2), at(count, -height / 2));
}

/** End clamps on the straight portions of the cover (1897121, 2078334). */
function addEnds(
  frame: ReturnType<typeof lowerLampFrame>,
  meshes: PartMeshes,
  pieces: number,
): void {
  const { face, size } = frame;
  const pad = roundedContour([25, size[1] - 14], 4, pieces);
  for (const end of [-1, 1]) {
    const origin = face(18, [end * (size[0] / 2 - 11), 0]);
    const outward = unit(add(origin, face(18, [0, 0]), -1));
    const side = fittingFace(origin, outward);
    cappedMolding(
      meshes.mesh('lower-ends', 'steel'),
      [section(side, -1, pad), section(side, 1.5, pad)],
      side(-1, [0, 0]),
      side(1.5, [0, 0]),
    );
    slottedScrew(meshes.mesh('lower-fasteners', 'steel'), side, 3, 4);
  }
}

export function addLowerLamp(
  surface: FrontSurface,
  side: 1 | -1,
  meshes: PartMeshes,
  pieces: number,
): void {
  const frame = lowerLampFrame(surface, side);
  const { face, size } = frame;
  const outline = roundedContour(size, 12, pieces);
  const at = (depth: number, widthInset: number, heightInset: number): Vec3[] =>
    section(
      face,
      depth,
      outline.map(([u, v]): Pt => [
        u * (1 - (2 * widthInset) / size[0]),
        v * (1 - (2 * heightInset) / size[1]),
      ]),
    );
  const wall = outline.map((p) => {
    const [, y, z] = face(0, p);
    return surface.wall(...surface.fromFrontView(z, y));
  });
  // The outer end of the flat housing stands clear of the curved skin: a tapered foot fills it.
  const foot = wall.map(([x, y, z]): Vec3 => [x - 1, y, z]);
  if (pieces === 1) {
    cappedMolding(
      meshes.mesh('rim', 'steel'),
      [foot, at(6, 0, 0)],
      face(-2, [0, 0]),
      face(6, [0, 0]),
    );
  } else {
    cappedMolding(
      meshes.mesh('seal', 'rubber'),
      [foot, at(2, 0, 0)],
      face(-2, [0, 0]),
      face(2, [0, 0]),
    );
    closedRim(meshes.mesh('rim', 'steel'), [at(1, 0, 0), at(5, 0, 0), at(7, 3, 2), at(3, 5, 4)]);
  }
  // The opaque reflector hides the body behind the transparent cover and the bulb.
  cappedMolding(
    meshes.mesh('lower-reflector', 'reflector'),
    [at(5, 6, 5)],
    face(4, [0, 0]),
    face(6, [0, 0]),
  );
  addLens(meshes.mesh('lens', 'lamp-glass'), face, at, pieces);
  if (pieces > 1) {
    addBulb(frame, meshes, pieces);
    // A frosted inner wall follows the shoulder all the way up to the vertical ribs.
    closedRim(meshes.mesh('lower-diffuser', 'opal-glass'), [
      at(6, 14, 7),
      at(31, 15, 8),
      at(box.proudMm - 6, 26, 11),
      at(box.proudMm - 7, 27, 12),
      at(31, 16, 9),
      at(6, 15, 8),
    ]);
    addFlutes(meshes.mesh('lower-flutes', 'opal-glass'), face, size);
    addEnds(frame, meshes, pieces);
  }
}
