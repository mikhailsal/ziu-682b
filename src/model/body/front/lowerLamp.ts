// Lower front lamp: one two-filament bulb behind a single cover, [К] pp. 163, 165, fig. 140.
import { frontEnd } from '../../../data/index';
import type { Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';
import type { PartMeshes } from '../../core/partMeshes';
import { add, revolve, unit } from '../../core/sweep';
import { cappedMolding, closedRim, fittingFace, section } from './fittings';
import { addSignalCover, lowerContour } from './signalCover';
import type { FrontSurface } from './surface';

const { side: box } = frontEnd.lamps;
const middle = ([a, b]: readonly [number, number]): number => (a + b) / 2;

/** The black wedge takes up the curvature behind the rigid cover (fig. 140). */
export function lowerLampFrame(surface: FrontSurface, side: 1 | -1) {
  const y = middle(box.y);
  const z = side * middle(box.z);
  const wall = surface.wall(...surface.fromFrontView(z, y));
  const normal: Vec3 = [1, 0, 0];
  const face = fittingFace(wall, normal);
  const size: Pt = [box.z[1] - box.z[0], box.y[1] - box.y[0]];
  return { face, size, normal };
}

function addBulb(frame: ReturnType<typeof lowerLampFrame>, meshes: PartMeshes, pieces: number) {
  const { face, normal } = frame;
  const centre = face(box.bulbDepthMm, [0, 0]);
  const along = unit(add(face(box.bulbDepthMm, [1, 0]), centre, -1));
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

export function addLowerLamp(
  surface: FrontSurface,
  side: 1 | -1,
  meshes: PartMeshes,
  pieces: number,
): void {
  const frame = lowerLampFrame(surface, side);
  const { face, size } = frame;
  const outline = lowerContour(size, 12, pieces);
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
  // The gasket follows the apron. The narrow carrier disappears under the glass.
  const foot = wall.map(([x, y, z]): Vec3 => [x - 1, y, z]);
  const seat = box.seatMm;
  const edge = at(seat - 1, 0, 0);
  cappedMolding(
    meshes.mesh('seal', 'rubber'),
    [foot, edge],
    face(-2, [0, 0]),
    face(seat - 1, [0, 0]),
  );
  const rim = meshes.mesh('rim', 'steel');
  if (pieces === 1) {
    cappedMolding(rim, [at(seat - 0.5, 0.5, 0.5)], face(seat - 1, [0, 0]), face(seat, [0, 0]));
  } else {
    closedRim(rim, [
      at(seat - 2, 0.5, 0.5),
      at(seat, 0.5, 0.5),
      at(seat, 4, 4),
      at(seat - 2, 4, 4),
    ]);
    cappedMolding(
      meshes.mesh('lower-reflector', 'reflector'),
      [at(seat, 5, 5)],
      face(seat - 0.5, [0, 0]),
      face(seat + 0.5, [0, 0]),
    );
    addBulb(frame, meshes, pieces);
  }
  addSignalCover({ ...frame, meshes, pieces, kind: 'side' });
}
