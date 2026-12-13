// Both front covers have a screw well in each sloping end. In [К], figs. 139a
// and 140, the upright lines beside the bulb are the inside of the cavity.
import { frontEnd } from '../../../data/index';
import { nth, type Pt } from '../../core/curve';
import { triangulate } from '../../core/holedGrid';
import type { MeshBuilder, Vec3 } from '../../core/meshBuilder';
import type { PartMeshes } from '../../core/partMeshes';
import { circle } from '../../core/sweep';
import { cappedMolding, type Face, join, roundedContour, section, slottedScrew } from './fittings';

interface Cover {
  readonly face: Face;
  readonly size: Pt;
  readonly pieces: number;
  readonly meshes: PartMeshes;
  readonly kind: 'marker' | 'side';
}

// A low arch along both long edges of the lower lens, visible from the front.
// Carry the same contour through the gasket, the mouth and the face.
export function lowerContour(size: Pt, radius: number, pieces: number, inset = 0): Pt[] {
  const outline = roundedContour(size, radius, pieces, inset);
  if (pieces === 1) return outline;
  const bow = frontEnd.lamps.side.crownMm;
  return outline.flatMap(([u, v], i) => {
    const next = nth(outline, (i + 1) % outline.length);
    const steps = Math.abs(next[0] - u) > size[0] / 2 ? 8 : 1;
    return Array.from({ length: steps }, (_, j): Pt => {
      const x = u + ((next[0] - u) * j) / steps;
      return [x, v * (1 - ((2 * bow) / size[1]) * ((2 * x) / size[0]) ** 2)];
    });
  });
}

/** A well in the thick glass at the end of the cover. */
function addSocket(
  fixture: Cover,
  lens: MeshBuilder,
  u: number,
  hole: readonly Pt[],
  lip: (p: Pt) => Vec3,
): void {
  const { face, meshes, pieces } = fixture;
  const lower = fixture.kind === 'side';
  const well = lower ? 10.5 : 11;
  const seat: Face = (d, [x, y]) => face(d, [x + u, y]);
  const bottom = section(face, well, hole);
  join(lens, hole.map(lip), bottom);
  const centre = seat(well, [0, 0]);
  bottom.forEach((p, i) => {
    lens.triangle(centre, p, nth(bottom, (i + 1) % bottom.length));
  });
  const ring = circle(4.5, hole.length);
  cappedMolding(
    meshes.mesh(lower ? 'lower-washers' : 'marker-sockets', 'rubber'),
    pieces === 1
      ? [section(seat, 12.8, ring)]
      : [section(seat, well + 0.1, ring), section(seat, 13, ring)],
    seat(well - 0.1, [0, 0]),
    seat(13.1, [0, 0]),
  );
  const screws = meshes.mesh(lower ? 'lower-fasteners' : 'marker-screws', 'steel');
  if (pieces > 1) slottedScrew(screws, seat, 14.4, 3.2);
  else cappedMolding(screws, [section(seat, 13.6, circle(3.2, 6))], centre, seat(14.4, [0, 0]));
}

function closeInside(fixture: Cover, lens: MeshBuilder, base: readonly Vec3[]): void {
  const { face, pieces } = fixture;
  const { seatMm, proudMm } = frontEnd.lamps[fixture.kind];
  const lower = fixture.kind === 'side';
  const contour = lower ? lowerContour : roundedContour;
  // On mobile the outside is unchanged. The unlit glass hides the cavity.
  let inside = base;
  let bottom = seatMm;
  if (pieces > 1) {
    const mouth = section(face, seatMm, contour(lower ? [156, 59] : [138, 50], 7, pieces));
    const slope = section(face, lower ? 33 : 29, contour(lower ? [148, 49] : [136, 44], 6, pieces));
    bottom = proudMm - 4;
    inside = section(face, bottom, contour(lower ? [124, 40] : [110, 38], 5, pieces));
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
function addBevels(fixture: Cover, lens: MeshBuilder, rim: Pt[], pane: Pt[]): void {
  const { face, pieces, kind } = fixture;
  const { seatMm, proudMm, panelMm, screwPitchMm } = frontEnd.lamps[kind];
  const low = seatMm + (kind === 'side' ? 3 : 5);
  const high = proudMm - 2;
  const slope = (high - low) / (Math.max(...rim.map(([u]) => u)) - panelMm[0] / 2);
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

export function addSignalCover(fixture: Cover): void {
  const { face, meshes, size, pieces } = fixture;
  const { seatMm, proudMm, panelMm } = frontEnd.lamps[fixture.kind];
  const lower = fixture.kind === 'side';
  const lens = lower
    ? meshes.mesh('lens', 'signal-glass')
    : meshes.mesh('marker-lens', 'opal-glass');
  const contour = lower ? lowerContour : roundedContour;
  const base = section(face, seatMm, contour(size, 12, pieces, lower ? 1 : 4));
  const shoulder = contour(size, 12, pieces, lower ? 1.5 : 5);
  const window = contour(panelMm, 6, pieces);
  if (lower && pieces === 1) {
    cappedMolding(
      lens,
      [base, section(face, proudMm, window)],
      face(seatMm, [0, 0]),
      face(proudMm, [0, 0]),
    );
    return;
  }
  closeInside(fixture, lens, base);
  join(lens, base, section(face, seatMm + (lower ? 3 : 5), shoulder));
  addBevels(fixture, lens, shoulder, window);
  const front = section(face, proudMm, contour(panelMm, 6, pieces, 3));
  const centre = pieces === 1 ? front : section(face, proudMm, contour(panelMm, 6, pieces, 4));
  join(lens, section(face, proudMm - 2, window), front);
  if (pieces > 1) join(lens, front, centre);
  centre.forEach((p, i) => {
    lens.triangle(face(proudMm, [0, 0]), p, nth(centre, (i + 1) % centre.length));
  });
}
