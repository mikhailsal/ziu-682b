// Front roof marker, [К] pp. 163–164, section 139a. The lens has sloping
// ends over two recessed screws and a hollow centre around a horizontal bulb.
import { frontEnd } from '../../../data/index';
import { nth, type Pt } from '../../core/curve';
import { triangulate } from '../../core/holedGrid';
import type { MeshBuilder, Vec3 } from '../../core/meshBuilder';
import type { PartMeshes } from '../../core/partMeshes';
import { add, circle, revolve, unit } from '../../core/sweep';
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
const { proudMm, seatMm, panelMm, screwPitchMm } = marker;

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

/** A well in the thick glass at the end of the cover. */
function addSocket(
  fixture: Marker,
  lens: MeshBuilder,
  u: number,
  hole: readonly Pt[],
  lip: (p: Pt) => Vec3,
): void {
  const { face, meshes, pieces } = fixture;
  const seat: Face = (d, [x, y]) => face(d, [x + u, y]);
  const bottom = section(face, 11, hole);
  join(lens, hole.map(lip), bottom);
  const centre = seat(11, [0, 0]);
  bottom.forEach((p, i) => {
    lens.triangle(centre, p, nth(bottom, (i + 1) % bottom.length));
  });
  const ring = circle(4.5, hole.length);
  cappedMolding(
    meshes.mesh('marker-sockets', 'rubber'),
    pieces === 1
      ? [section(seat, 12.8, ring)]
      : [section(seat, 11.1, ring), section(seat, 13, ring)],
    seat(10.9, [0, 0]),
    seat(13.1, [0, 0]),
  );
  const screws = meshes.mesh('marker-screws', 'steel');
  if (pieces > 1) slottedScrew(screws, seat, 14.4, 3.2);
  else cappedMolding(screws, [section(seat, 13.6, circle(3.2, 6))], centre, seat(14.4, [0, 0]));
}

function closeInside(fixture: Marker, lens: MeshBuilder, base: readonly Vec3[]): void {
  const { face, pieces } = fixture;
  // On mobile the outside is unchanged. The unlit glass hides the cavity.
  let inside = base;
  let bottom = seatMm;
  if (pieces > 1) {
    const mouth = section(face, seatMm, roundedContour([138, 50], 7, pieces));
    const slope = section(face, 29, roundedContour([136, 44], 6, pieces));
    bottom = proudMm - 4;
    inside = section(face, bottom, roundedContour([110, 38], 5, pieces));
    join(lens, mouth, base);
    join(lens, slope, mouth);
    join(lens, inside, slope);
  }
  inside.forEach((p, i) => {
    lens.triangle(face(bottom, [0, 0]), nth(inside, (i + 1) % inside.length), p);
  });
}

/** Keep the two ends planar. Only these trapezoids have holes. Triangulating
 * the full band across the four round corners leaves diagonal dents in the glass. */
function addBevels(fixture: Marker, lens: MeshBuilder, rim: Pt[], pane: Pt[]): void {
  const { face, pieces, size } = fixture;
  const low = seatMm + 5;
  const high = proudMm - 2;
  const slope = (high - low) / ((size[0] - panelMm[0]) / 2 - 5);
  const lip = ([u, v]: Pt) => face(high - (Math.abs(u) - panelMm[0] / 2) * slope, [u, v]);
  const band = (t: number): Pt[] =>
    rim.map(([u, v], i) => {
      const [x, y] = nth(pane, i);
      return [u + t * (x - u), v + t * (y - v)];
    });
  const support = pieces > 1 ? 0.025 : 0;
  const a = band(support);
  const b = band(1 - support);
  const base = section(face, low + support * (high - low), a);
  const top = section(face, high - support * (high - low), b);
  if (support) {
    join(lens, section(face, low, rim), base);
    join(lens, top, section(face, high, pane));
  }
  for (let i = 0; i < a.length; i += 1) {
    const j = (i + 1) % a.length;
    const p = nth(a, i),
      q = nth(a, j);
    if (Math.abs(p[0] - q[0]) > 1e-6) {
      lens.quad(nth(base, i), nth(base, j), nth(top, j), nth(top, i));
      continue;
    }
    const u = (Math.sign(p[0]) * screwPitchMm) / 2;
    const hole = circle(5, pieces === 1 ? 6 : 4 * pieces, [u, 0]);
    const ring = pieces === 1 ? hole : circle(5.7, hole.length, [u, 0]);
    const end = [p, q, nth(b, j), nth(b, i)];
    for (const [r, s, t] of triangulate(end, [ring])) lens.triangle(lip(r), lip(s), lip(t));
    if (pieces > 1) join(lens, ring.map(lip), hole.map(lip));
    addSocket(fixture, lens, u, hole, lip);
  }
}

function addCover(fixture: Marker): void {
  const { face, meshes, size, pieces } = fixture;
  const lens = meshes.mesh('marker-lens', 'opal-glass');
  const base = section(face, seatMm, roundedContour(size, 12, pieces, 4));
  const shoulder = roundedContour(size, 12, pieces, 5);
  const window = roundedContour(panelMm, 6, pieces);
  closeInside(fixture, lens, base);
  join(lens, base, section(face, seatMm + 5, shoulder));
  addBevels(fixture, lens, shoulder, window);
  const front = section(face, proudMm, roundedContour(panelMm, 6, pieces, 3));
  const centre =
    pieces === 1 ? front : section(face, proudMm, roundedContour(panelMm, 6, pieces, 4));
  join(lens, section(face, proudMm - 2, window), front);
  if (pieces > 1) join(lens, front, centre);
  centre.forEach((p, i) => {
    lens.triangle(face(proudMm, [0, 0]), p, nth(centre, (i + 1) % centre.length));
  });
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
  addCover(fixture);
  if (pieces > 1) addBulb(fixture, frame.bulb, frame.normal);
}
