// Where the vertices of the body shell stand: stations round the plan contour, levels up the
// wall and shares across the roof. The density follows the bend of the curves, so a level of
// quality is one pair of numbers: the greatest bend of a piece and its greatest length.
import { formCurve, shellForm } from '../../data/index';
import type { QualityLevel } from '../core/builtPart';
import { nth, resample, splitLong, type Pt } from '../core/curve';
import type { Vec3 } from '../core/meshBuilder';
import {
  CAP_HEIGHTS,
  capEdgeLine,
  capLine,
  capPlan,
  capStations,
  capTop,
  flareShares,
} from './frontCap';
import { edgeAlong, roofEdge, type EdgePlace } from './shellEdge';
import {
  endLean,
  planPieces,
  roofHeight,
  roofMeetsWall,
  skirtHeight,
  wallScale,
} from './shellForm';

interface Sampling {
  /** The greatest bend of one piece of a curve, degrees. */
  readonly turnDeg: number;
  /** The greatest length of one piece along the body, millimetres. */
  readonly lengthMm: number;
  /** The greatest length of one piece across the roof: its arch is flat, so the bend alone is not enough. */
  readonly acrossMm: number;
  /** The greatest height of a row of faces of the wall, millimetres. */
  readonly bandMm: number;
  /**
   * Rows where the corner of the front draws in: the wall is curved up its height there, and a
   * row turns by its share of the difference between the two contours.
   */
  readonly flareRows: number;
  /**
   * Rows of faces round the edge of the roof on a cap. Two rows meet at the quarter turn divided
   * by their number plus the turn of the plan contour between two stations, and the sum stays
   * below the limit of the smoothness test.
   */
  readonly edgeFaces: number;
}

/** The reference surface is finer than any level shown: its own faces stay within half a millimetre of the shape. */
export type ShellDensity = QualityLevel | 'reference';

const SAMPLING: Readonly<Record<ShellDensity, Sampling>> = {
  high: { turnDeg: 4.5, lengthMm: 500, acrossMm: 300, bandMm: 600, flareRows: 8, edgeFaces: 20 },
  medium: { turnDeg: 8, lengthMm: 1000, acrossMm: 450, bandMm: 1200, flareRows: 5, edgeFaces: 12 },
  mobile: { turnDeg: 12, lengthMm: 2500, acrossMm: 650, bandMm: 3000, flareRows: 2, edgeFaces: 7 },
  // rows of 40 mm: the wall bends where an end begins to lean and where the corner of the front
  // draws in, and the skin of the finished body has vertices in between
  reference: { turnDeg: 2, lengthMm: 150, acrossMm: 150, bandMm: 40, flareRows: 1, edgeFaces: 24 },
};

const SILL_MM = shellForm.frontCap.sillMm;
/**
 * The heights every wall has a row of vertices on: the belt, where the sides begin to lean, and
 * the heights where the front cap changes its plan contour. The sill is there twice: it is level,
 * so its two edges are two rows at one height, and nowhere but on the front cap do they differ.
 * Between two rows, and from the skirt to the first and from the last to the top, the wall is cut
 * into rows.
 */
const KNOTS = [...new Set([...CAP_HEIGHTS, shellForm.wall.beltHeightMm]), SILL_MM].sort(
  (a, b) => a - b,
);
/** The level of the top of the wall: a level is the number of a band plus a share of its height. */
export const WALL_TOP = KNOTS.length + 1;
const FLARE_BAND = KNOTS.indexOf(shellForm.frontCap.tighten[0]) + 1;
/** The band of the wall that is the sill of the front cap: its own surface on that cap. */
export const SILL_BAND = KNOTS.indexOf(SILL_MM) + 1;

/** A place on the plan contour of the door side with the wall that stands on it. */
export interface Station {
  /** The plan point below the belt: along the body and half-width. */
  readonly xp: number;
  readonly zp: number;
  /** The plan point the top of the wall stands on: on the front cap it differs (frontCap). */
  readonly top: Pt;
  /** Where the wall meets the roof: height and half-width there. */
  readonly topY: number;
  readonly topZ: number;
  /** The lower edge of the wall. */
  readonly bottomY: number;
  /** Where the wall ends: at the roof on a side, below it by the rounding of the roof edge on a cap. */
  readonly wallTopY: number;
  /** The rounded edge of the roof on a cap, from the wall up to the roof; empty on a side. */
  readonly crown: readonly Vec3[];
}

export interface ShellGrid {
  /** From the centre of the rear round the door side to the centre of the front. */
  readonly stations: readonly Station[];
  /** Shares of the half-width across the roof, from 0 on the ridge to 1 at the wall. */
  readonly across: readonly number[];
  /** Levels of the wall from 0 at the skirt to `WALL_TOP`: a band and a share of its height. */
  readonly levels: readonly number[];
  /** Stations of the flat middle of the rear, the first of the list. */
  readonly flat: number;
  /** Stations of the middle of the front between its corners, the last of the list. */
  readonly frontFlat: number;
  /** Station index of the seam of the rear cap with the side, and of the front cap. */
  readonly rearSeam: number;
  readonly frontSeam: number;
}

/** A place of a cap with the rounding of its roof edge; `rounding` gives the place and the rows. */
export interface Rounding {
  readonly place: EdgePlace;
  readonly faces: number;
}

/** The wall above a plan point of the door side; with a rounding, the wall of an end cap. */
export function station(xp: number, zp: number, rounding?: Rounding): Station {
  const top = capTop(xp, zp);
  const topY = roofMeetsWall(top[1]);
  const base = { xp, zp, top, topY, topZ: top[1] * wallScale(topY), bottomY: skirtHeight(xp) };
  if (rounding === undefined) return { ...base, wallTopY: topY, crown: [] };
  return { ...base, ...roofEdge(top, topY, rounding.place, rounding.faces) };
}

/**
 * Stations of the flat middle of the rear. Their tops stand at the same shares of the width as
 * the roof vertices of the last cross line.
 */
function flatStations(edge: Station, across: readonly number[], rounding: Rounding): Station[] {
  return across.slice(0, -1).map((share) => {
    const topZ = share * edge.topZ;
    const topY = roofHeight(topZ);
    const zp = topZ / wallScale(topY);
    const top: Pt = [edge.xp, zp];
    const rounded = roofEdge(top, topY, rounding.place, rounding.faces);
    return { xp: edge.xp, zp, top, topY, topZ, bottomY: edge.bottomY, ...rounded };
  });
}

function roofShares(sampling: Sampling, maxTurn: number): number[] {
  const half = shellForm.roof.gutterHalfWidthMm;
  const dense: Pt[] = [];
  for (let z = 0; z <= half; z += 4) dense.push([z, roofHeight(z)]);
  return resample(dense, maxTurn, sampling.acrossMm).map(([z]) => z / half);
}

/**
 * The stations of the front cap from its seam to the axis. In the middle the pieces are as short
 * as across the roof: the top of the wall follows the arch there.
 */
function frontStations(sampling: Sampling, maxTurn: number): Station[] {
  const line = capLine();
  const place = edgeAlong(capEdgeLine(), 'first');
  const middle = shellForm.front.flatHalfWidthMm;
  const kept = capStations(line, maxTurn, (zp) =>
    zp < middle ? sampling.acrossMm : sampling.lengthMm,
  );
  return kept.map((i) => {
    const [x, z] = nth(line, i);
    return station(x, z, { place: place(capTop(x, z)), faces: sampling.edgeFaces });
  });
}

/** The levels of the rows of the wall: every band in equal rows no higher than `bandMm`. */
function wallLevels(sampling: Sampling): number[] {
  const skirt = Math.min(...formCurve('skirt-line').points.map(([, y]) => y));
  const bounds = [skirt, ...KNOTS, shellForm.roof.apexHeightMm];
  const levels: number[] = [];
  for (let band = 0; band < WALL_TOP; band += 1) {
    const height = nth(bounds, band + 1) - nth(bounds, band);
    const rows = Math.max(Math.ceil(height / sampling.bandMm), 1);
    const flared = band === FLARE_BAND && rows < sampling.flareRows;
    const shares = flared
      ? flareShares(sampling.flareRows).slice(0, -1)
      : Array.from({ length: rows }, (_, k) => k / rows);
    levels.push(...shares.map((part) => band + part));
  }
  return [...levels, WALL_TOP];
}

export function shellGrid(density: ShellDensity): ShellGrid {
  const sampling = SAMPLING[density];
  const maxTurn = (sampling.turnDeg * Math.PI) / 180;
  const across = roofShares(sampling, maxTurn);
  const pieces = planPieces();
  const rear = resample(pieces.rear, maxTurn, sampling.lengthMm);
  const side = splitLong(pieces.side, sampling.lengthMm);
  const front = frontStations(sampling, maxTurn);
  const faces = sampling.edgeFaces;
  const rearPlace = edgeAlong(pieces.rear, 'last');
  const contour = [
    ...rear.map(([x, z]) => station(x, z, { place: rearPlace([x, z]), faces })),
    ...side.slice(1, -1).map(([x, z]) => station(x, z)),
  ];
  const rearFlat = flatStations(nth(contour, 0), across, {
    place: { inward: [1, 0], radiusMm: shellForm.roofEdge.radiusMm },
    faces,
  });
  const flat = rearFlat.length;
  return {
    stations: [...rearFlat, ...contour, ...front],
    across,
    levels: wallLevels(sampling),
    flat,
    frontFlat: front.filter((at) => at.zp < shellForm.front.flatHalfWidthMm - 1e-6).length,
    rearSeam: flat + rear.length - 1,
    frontSeam: flat + rear.length - 1 + side.length - 1,
  };
}

/** The height of a level of the wall above a station. */
function wallHeight(at: Station, level: number): number {
  const band = Math.floor(level);
  const knot = (i: number): number => {
    if (i === 0) return at.bottomY;
    return i === WALL_TOP ? at.wallTopY : nth(KNOTS, i - 1);
  };
  return knot(band) + (level - band) * (knot(band + 1) - knot(band));
}

function wallAt([x, z]: Pt, y: number): Vec3 {
  return [x + endLean(x, y), y, z * wallScale(y)];
}

/** A vertex of the wall above a station at a level of the wall, on the door side. */
export function wallPoint(at: Station, level: number): Vec3 {
  if (level >= WALL_TOP) return wallAt(at.top, at.wallTopY);
  const y = wallHeight(at, level);
  // past the sill band the row at the height of the sill is its inner edge
  return wallAt(capPlan(at.xp, at.zp, y, level > SILL_BAND), y);
}

/** Where the roof begins above a station: the end of the rounding on a cap, the top of the wall on a side. */
export function roofEdgePoint(at: Station): Vec3 {
  return at.crown.length > 0 ? nth(at.crown, at.crown.length - 1) : wallPoint(at, WALL_TOP);
}

/** A vertex of the roof on the cross line of a station at a share of its half-width. */
export function roofPoint(at: Station, share: number): Vec3 {
  if (share >= 1) return wallPoint(at, WALL_TOP);
  const z = share * at.topZ;
  const y = roofHeight(z);
  return [at.top[0] + endLean(at.top[0], y), y, z];
}
