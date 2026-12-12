// The roof marker has a single broad face and two swept ends. On 1503104 the
// missing cover exposes the narrow foot. Both ends are visible on 2078334/35.
import { frontEnd } from '../../../data/index';
import { nth, type Pt } from '../../core/curve';
import { triangulate } from '../../core/holedGrid';
import type { MeshBuilder, Vec3 } from '../../core/meshBuilder';
import type { PartMeshes } from '../../core/partMeshes';
import { circle } from '../../core/sweep';
import {
  cappedMolding,
  type Face,
  fittingFace,
  join,
  roundedContour,
  section,
  slottedScrew,
} from './fittings';
import type { FrontSurface } from './surface';

const { marker } = frontEnd.lamps;
const { proudMm, panelMm, screwPitchMm } = marker;

interface Marker {
  readonly face: Face;
  readonly size: Pt;
  readonly pieces: number;
  readonly meshes: PartMeshes;
}

// Long edges need intermediate contacts: the corner retreats more at the
// outside end, and the upper edge lies on a different arc from the lower one.
function footOutline({ size, pieces }: Marker): Pt[] {
  const outline = roundedContour(size, 12, pieces);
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
    meshes.mesh('marker-rim', 'steel'),
    [layer(2), section(face, 8, outline)],
    face(1, [0, 0]),
    face(8, [0, 0]),
  );
}

/** A screw sits down in a dark recess cut into each of the two sloping ends. */
function addSocket(
  fixture: Marker,
  lens: MeshBuilder,
  u: number,
  hole: readonly Pt[],
  lip: (p: Pt) => Vec3,
): void {
  const { face, meshes, pieces } = fixture;
  const seat: Face = (d, [x, y]) => face(d, [x + u, y]);
  const bottom = section(face, 12, hole);
  join(lens, hole.map(lip), bottom);
  const centre = seat(12, [0, 0]);
  bottom.forEach((p, i) => {
    lens.triangle(centre, p, nth(bottom, (i + 1) % bottom.length));
  });
  const ring = circle(6.8, hole.length);
  cappedMolding(
    meshes.mesh('marker-sockets', 'rubber'),
    pieces === 1 ? [section(seat, 15, ring)] : [section(seat, 12.2, ring), section(seat, 15, ring)],
    seat(11.8, [0, 0]),
    seat(15.1, [0, 0]),
  );
  const screws = meshes.mesh('marker-screws', 'steel');
  if (pieces > 1) slottedScrew(screws, seat, 16.4, 3.5);
  else cappedMolding(screws, [section(seat, 15.6, circle(3.5, 6))], centre, seat(16.4, [0, 0]));
}

function addCover(fixture: Marker): void {
  const { face, meshes, size, pieces } = fixture;
  const lens = meshes.mesh('marker-lens', 'lamp-glass');
  const base = section(face, 7, roundedContour(size, 12, pieces, 1.5));
  const shoulder = roundedContour(size, 12, pieces, 4);
  const window = roundedContour(panelMm, 6, pieces);
  const edge = (p: Pt) => face(21, p);
  const pane = (p: Pt) => face(proudMm - 2, p);
  const lip = ([u, v]: Pt) => {
    const t = (Math.abs(u) - panelMm[0] / 2) / ((size[0] - panelMm[0]) / 2 - 4);
    return face(proudMm - 2 - t * (proudMm - 23), [u, v]);
  };
  const ends = [-screwPitchMm / 2, screwPitchMm / 2];
  const holes = ends.map((u) => circle(7.5, pieces === 1 ? 6 : 4 * pieces, [u, 0]));
  const rim = new Set(shoulder);
  const panel = new Set(window);
  const at = (p: Pt): Vec3 => {
    if (rim.has(p)) return edge(p);
    return panel.has(p) ? pane(p) : lip(p);
  };
  join(lens, base, shoulder.map(edge));
  base.forEach((p, i) => {
    lens.triangle(face(7, [0, 0]), nth(base, (i + 1) % base.length), p);
  });
  for (const [a, b, c] of triangulate(shoulder, [window, ...holes])) {
    lens.triangle(at(a), at(b), at(c));
  }
  // A narrow roll separates the nearly flat face from the bevels. Keeping
  // the long facets of the face off the bevel stops diagonal shading across it.
  const front = section(face, proudMm, roundedContour(panelMm, 6, pieces, 2));
  join(lens, window.map(pane), front);
  front.forEach((p, i) => {
    lens.triangle(face(proudMm, [0, 0]), p, nth(front, (i + 1) % front.length));
  });
  holes.forEach((hole, i) => {
    addSocket(fixture, lens, nth(ends, i), hole, lip);
  });
  cappedMolding(
    meshes.mesh('marker-reflector', 'lamp'),
    [
      section(face, 11, roundedContour([129, 52], 9, pieces)),
      section(face, proudMm - 6, window),
      section(face, proudMm - 5, roundedContour(panelMm, 6, pieces, 3)),
    ],
    face(10, [0, 0]),
    face(proudMm - 5, [0, 0]),
  );
}

export function addRoofMarker(
  surface: FrontSurface,
  side: 1 | -1,
  meshes: PartMeshes,
  pieces: number,
): void {
  const { y, z } = marker;
  const centre = surface.fromFrontView(side * ((z[0] + z[1]) / 2), (y[0] + y[1]) / 2);
  const normal = surface.normal(...centre);
  const face = fittingFace(surface.wall(...centre), normal);
  // The front elevation gives the projected width. Recover the length along the tangent.
  const width = ((z[1] - z[0]) * Math.hypot(normal[0], normal[2])) / normal[0];
  const size: Pt = [width, y[1] - y[0]];
  const fixture = { face, size, meshes, pieces };
  addFoot(surface, fixture);
  addCover(fixture);
}
