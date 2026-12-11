// Where the vertices of the body shell stand: stations round the plan contour, levels up the
// wall and shares across the roof. The density follows the bend of the curves, so a level of
// quality is one pair of numbers: the greatest bend of a piece and its greatest length.
import { shellForm } from '../../data/index';
import type { QualityLevel } from '../core/builtPart';
import { nth, resample, splitLong, type Pt } from '../core/curve';
import type { Vec3 } from '../core/meshBuilder';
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
  /** Rows of faces up the wall; even, so that the belt of the sides falls on a row line. */
  readonly levels: number;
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
  high: { turnDeg: 4.5, lengthMm: 500, acrossMm: 300, levels: 8, edgeFaces: 20 },
  medium: { turnDeg: 8, lengthMm: 1000, acrossMm: 450, levels: 6, edgeFaces: 12 },
  mobile: { turnDeg: 12, lengthMm: 2500, acrossMm: 650, levels: 4, edgeFaces: 7 },
  // 64 rows up the wall: the wall bends at the belt and where an end begins to lean, and the
  // skin of the finished body has vertices on those lines
  reference: { turnDeg: 2, lengthMm: 150, acrossMm: 150, levels: 64, edgeFaces: 24 },
};

/** A place on the plan contour of the door side with the wall that stands on it. */
export interface Station {
  /** The plan point below the belt: along the body and half-width. */
  readonly xp: number;
  readonly zp: number;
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
  /** Shares of the wall height, from 0 at the skirt to 1 at the roof. */
  readonly levels: readonly number[];
  /** Stations of the flat middle of each end: the first `flat` and the last `flat` of the list. */
  readonly flat: number;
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
  const topY = roofMeetsWall(zp);
  const base = { xp, zp, topY, topZ: zp * wallScale(topY), bottomY: skirtHeight(xp) };
  if (rounding === undefined) return { ...base, wallTopY: topY, crown: [] };
  return { ...base, ...roofEdge([xp, zp], topY, rounding.place, rounding.faces) };
}

/**
 * Stations of the flat middle of an end. Their tops stand at the same shares of the width as
 * the roof vertices of the last cross line, so the cap and the roof share every vertex of the edge.
 */
function flatStations(edge: Station, across: readonly number[], rounding: Rounding): Station[] {
  return across.slice(0, -1).map((share) => {
    const topZ = share * edge.topZ;
    const topY = roofHeight(topZ);
    const zp = topZ / wallScale(topY);
    const rounded = roofEdge([edge.xp, zp], topY, rounding.place, rounding.faces);
    return { xp: edge.xp, zp, topY, topZ, bottomY: edge.bottomY, ...rounded };
  });
}

function roofShares(sampling: Sampling, maxTurn: number): number[] {
  const half = shellForm.roof.gutterHalfWidthMm;
  const dense: Pt[] = [];
  for (let z = 0; z <= half; z += 4) dense.push([z, roofHeight(z)]);
  return resample(dense, maxTurn, sampling.acrossMm).map(([z]) => z / half);
}

export function shellGrid(density: ShellDensity): ShellGrid {
  const sampling = SAMPLING[density];
  const maxTurn = (sampling.turnDeg * Math.PI) / 180;
  const across = roofShares(sampling, maxTurn);
  const pieces = planPieces();
  const rear = resample(pieces.rear, maxTurn, sampling.lengthMm);
  const side = splitLong(pieces.side, sampling.lengthMm);
  const front = resample(pieces.front, maxTurn, sampling.lengthMm);
  const faces = sampling.edgeFaces;
  const cap = (
    points: readonly Pt[],
    dense: readonly Pt[],
    seamAt: 'first' | 'last',
  ): Station[] => {
    const place = edgeAlong(dense, seamAt);
    return points.map((point) => station(point[0], point[1], { place: place(point), faces }));
  };
  const contour = [
    ...cap(rear, pieces.rear, 'last'),
    ...side.slice(1, -1).map(([x, z]) => station(x, z)),
    ...cap(front, pieces.front, 'first'),
  ];
  const full = shellForm.roofEdge.radiusMm;
  const rearFlat = flatStations(nth(contour, 0), across, {
    place: { inward: [1, 0], radiusMm: full },
    faces,
  });
  const frontFlat = flatStations(nth(contour, contour.length - 1), across, {
    place: { inward: [-1, 0], radiusMm: full },
    faces,
  }).reverse();
  const levels = Array.from({ length: sampling.levels + 1 }, (_, j) => j / sampling.levels);
  const flat = rearFlat.length;
  return {
    stations: [...rearFlat, ...contour, ...frontFlat],
    across,
    levels,
    flat,
    rearSeam: flat + rear.length - 1,
    frontSeam: flat + rear.length - 1 + side.length - 1,
  };
}

/** A vertex of the wall above a station at a share of the wall height, on the door side. */
export function wallPoint(at: Station, level: number): Vec3 {
  const y = level >= 1 ? at.wallTopY : at.bottomY + level * (at.wallTopY - at.bottomY);
  return [at.xp + endLean(at.xp, y), y, at.zp * wallScale(y)];
}

/** Where the roof begins above a station: the end of the rounding on a cap, the top of the wall on a side. */
export function roofEdgePoint(at: Station): Vec3 {
  return at.crown.length > 0 ? nth(at.crown, at.crown.length - 1) : wallPoint(at, 1);
}

/** A vertex of the roof on the cross line of a station at a share of its half-width. */
export function roofPoint(at: Station, share: number): Vec3 {
  if (share >= 1) return wallPoint(at, 1);
  const z = share * at.topZ;
  const y = roofHeight(z);
  return [at.xp + endLean(at.xp, y), y, z];
}
