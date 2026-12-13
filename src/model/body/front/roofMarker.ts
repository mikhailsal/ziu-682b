// Front roof marker, [К] pp. 163–164, section 139a. The lens has sloping
// ends over two recessed screws and a hollow centre around a horizontal bulb.
import { frontEnd } from '../../../data/index';
import { nth, type Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';
import type { PartMeshes } from '../../core/partMeshes';
import { add, revolve, unit } from '../../core/sweep';
import { cappedMolding, type Face, fittingFace, roundedContour, section } from './fittings';
import { addSignalCover } from './signalCover';
import type { FrontSurface } from './surface';

const { marker } = frontEnd.lamps;
const { seatMm } = marker;

interface Marker {
  readonly face: Face;
  readonly size: Pt;
  readonly pieces: number;
  readonly meshes: PartMeshes;
}

/** The rigid housing spans the pressing. Its direction in plan follows the
 * chord between its ends and its vertical axis follows the wall above it. */
export function markerFrame(surface: FrontSurface, side: 1 | -1) {
  const { y, z } = marker;
  const h = (y[0] + y[1]) / 2;
  const middle = side * ((z[0] + z[1]) / 2);
  const wall = (width: number) => surface.wall(...surface.fromFrontView(width, h));
  const dx = wall(side * z[0])[0] - wall(side * z[1])[0];
  const width = Math.hypot(z[1] - z[0], dx);
  const rise = surface.normal(...surface.fromFrontView(middle, y[1]))[1];
  const normal = unit([
    (z[1] - z[0]) / width,
    rise / Math.sqrt(1 - rise ** 2),
    (side * dx) / width,
  ]);
  const face = fittingFace(wall(middle), normal);
  const size: Pt = [width, y[1] - y[0]];
  return { face, size, normal, bulb: face(marker.bulbDepthMm, [0, 0]) };
}

// Long edges need intermediate contacts: the corner retreats more at the
// outside end, and the upper edge lies on a different arc from the lower one.
function footOutline({ size, pieces }: Marker, inset = 0): Pt[] {
  const outline = roundedContour(size, 12, pieces, inset);
  const steps = pieces === 1 ? 2 : 8;
  return outline.flatMap((p, i) => {
    const q = nth(outline, (i + 1) % outline.length);
    if (Math.abs(p[0] - q[0]) < size[0] / 2) return [p];
    return Array.from({ length: steps }, (_, j): Pt => [p[0] + ((q[0] - p[0]) * j) / steps, p[1]]);
  });
}

function addFoot(surface: FrontSurface, fixture: Marker): void {
  const { face, meshes } = fixture;
  const outline = footOutline(fixture);
  const back = outline.map((p) => {
    const [, y, z] = face(0, p);
    return surface.wall(...surface.fromFrontView(z, y));
  });
  const layer = (offset: number) => back.map(([x, y, z]): Vec3 => [x + offset, y, z]);
  cappedMolding(
    meshes.mesh('marker-gasket', 'rubber'),
    [layer(-3), layer(3)],
    face(-3, [0, 0]),
    face(2, [0, 0]),
  );
  cappedMolding(
    meshes.mesh('marker-rim', 'plastic'),
    [layer(2), section(face, seatMm, footOutline(fixture, 4))],
    face(1, [0, 0]),
    face(seatMm, [0, 0]),
  );
}

function addBulb(fixture: Marker, bulb: Vec3, normal: Vec3): void {
  const { face, meshes, pieces } = fixture;
  const along = unit(add(face(marker.bulbDepthMm, [1, 0]), bulb, -1));
  const axis = { origin: bulb, along, side: normal };
  const sides = pieces * 4;
  const radius = marker.bulbDepthMm - seatMm + 0.25;
  revolve(
    meshes.mesh('marker-holder', 'steel'),
    [
      [-54, 0],
      [-54, radius],
      [-36, radius],
      [-36, 8],
      [-24, 8],
      [-24, 0],
    ],
    axis,
    sides,
  );
  revolve(
    meshes.mesh('marker-bulb', 'lamp'),
    [
      [-24, 0],
      [-24, 6],
      [-20, 7],
      [-6, 12],
      [0, 13],
      [6, 11.5],
      [11, 7],
      [13, 0],
    ],
    axis,
    sides,
  );
}

export function addRoofMarker(
  surface: FrontSurface,
  side: 1 | -1,
  meshes: PartMeshes,
  pieces: number,
): void {
  const frame = markerFrame(surface, side);
  const fixture = { ...frame, meshes, pieces };
  addFoot(surface, fixture);
  addSignalCover({ ...fixture, kind: 'marker' });
  if (pieces > 1) addBulb(fixture, frame.bulb, frame.normal);
}
