// The front cap above its drawn plan contour (data: shellForm.frontCap). The drawn contour stays
// the parameter of the cap: every plan point of it is moved to where the wall stands at a height.
// Four contours follow one another up the wall: the drawn one with a bowed middle at the bumper,
// a bowed wall with a tight corner at the belt, the two bent panes with a tight corner behind a
// sill, and the same panes with a wider corner under the roof. The shell and the parts of the
// front end read the cap from here, so they agree.
import { shellForm } from '../../data/index';
import { distance, nth, turnAt, type Pt } from '../core/curve';
import { cornerBlendFrom, cornerDepth, planPieces, wallScale } from './shellForm';

const { front, wall, frontCap } = shellForm;
const HALF = wall.halfWidthMm;
const FLAT = front.flatHalfWidthMm;
const SEAM = shellForm.capSeamMm;
const VEE = Math.tan((frontCap.veeDeg * Math.PI) / 180);
/** Where the fitted corner of the drawing gives way to its blend into the side: the depth there. */
const BLEND_DEPTH = cornerDepth(front, cornerBlendFrom(front));
/** The depth where the drawn corner reaches the side. */
const SIDE_DEPTH = cornerDepth(front, HALF) + shellForm.cornerBlendMm;

/**
 * The heights where the cap changes its contour: the wall has a row of vertices on each, and two
 * at the height of the sill, one along each of its edges.
 */
export const CAP_HEIGHTS: readonly number[] = [
  ...frontCap.tighten,
  frontCap.sillMm,
  ...frontCap.brow,
];

const BOW_SLOPE = (2 * frontCap.bowMm) / FLAT;

/** The bow of the middle: a parabola that reaches `bowMm` at the edge of the drawn flat middle. */
const middleBow = (zp: number): number => frontCap.bowMm * (zp / FLAT) ** 2;

/** What the bow adds to the drawn contour: past the middle it dies out into the corner. */
function drawnBow(zp: number): number {
  if (zp <= FLAT) return middleBow(zp);
  const span = frontCap.bowFadeMm;
  const t = Math.min(1, (zp - FLAT) / span);
  return (
    frontCap.bowMm * (2 * t ** 3 - 3 * t * t + 1) + BOW_SLOPE * span * (t ** 3 - 2 * t * t + t)
  );
}

/** The half-width where the corner arc of a contour of a radius begins, its face turned `angle`. */
const turnAtZ = (radius: number, angle: number): number => HALF - radius * (1 - Math.sin(angle));

const BELT_SWEEP = (frontCap.beltSweepDeg * Math.PI) / 180;
const BELT_TURN_Z = turnAtZ(frontCap.beltCornerRadiusMm, BELT_SWEEP);
/** Where the straight wall at the belt begins to turn to its corner. */
const SWEEP_FROM = FLAT + frontCap.bowFadeMm;

/**
 * The depth of the wall at the belt: past the middle the bow levels out and the wall is straight,
 * then it turns evenly, `beltSweepDeg` in all, on its way to the corner.
 */
function beltDepth(zp: number): number {
  if (zp <= FLAT) return middleBow(zp);
  const fade = frontCap.bowFadeMm;
  const past = Math.min(zp - FLAT, fade);
  const sweep = Math.max(0, zp - SWEEP_FROM);
  return (
    frontCap.bowMm +
    BOW_SLOPE * (past - (past * past) / (2 * fade)) +
    (Math.tan(BELT_SWEEP) * sweep * sweep) / (2 * (BELT_TURN_Z - SWEEP_FROM))
  );
}

/**
 * The slope of the chord of a pane in plan at a height. The wall narrows upwards and the plan
 * point is scaled with it, so the slope is scaled the same way and the chords of a pane lie in
 * one plane. Above the panes the slope is kept, so the top of the wall stands on one contour.
 */
const paneSlope = (y: number): number => VEE * wallScale(Math.min(y, frontCap.brow[0]));

/** A pane begins where the face of the middle pillar ends. */
const PANE_FROM = 2 * frontCap.pillarHalfMm;

/**
 * Where a bent pane ends and its corner begins, and the slope of the pane there. The bend adds
 * to the slope of the chord at the outer edge, and the corner begins where the wall has that
 * slope, so the two are found together.
 */
function paneEnd(slope: number, radius: number): { end: number; endSlope: number } {
  let endSlope = slope;
  let end = turnAtZ(radius, Math.atan(endSlope));
  for (let i = 0; i < 3; i += 1) {
    endSlope = slope + (4 * frontCap.paneBendMm) / (end - PANE_FROM);
    end = turnAtZ(radius, Math.atan(endSlope));
  }
  return { end, endSlope };
}

/**
 * The depth of a pane that ends at `end`: the chord of the slope less the arc of the bend. By
 * the axis the pane runs into the face of the middle pillar without a crease.
 */
function paneDepth(zp: number, slope: number, end: number): number {
  const half = (end - PANE_FROM) / 2;
  const first = slope - (2 * frontCap.paneBendMm) / half;
  if (zp <= PANE_FROM) return (first * zp * zp) / (2 * PANE_FROM);
  const t = (zp - PANE_FROM - half) / half;
  return (first * PANE_FROM) / 2 + slope * (zp - PANE_FROM) - frontCap.paneBendMm * (1 - t * t);
}

/**
 * Where the face of the cap ends on the drawn contour and its corner begins, for every contour
 * above the drawn one: the half-width where the corner beside the panes begins. A contour whose
 * own corner begins elsewhere has its face drawn together or apart by the difference.
 */
const FACE_END = paneEnd(VEE, frontCap.cornerRadiusMm).end;

/** A contour with a tight corner: its face, the slope of the face at the corner, the radius. */
interface Tight {
  readonly face: (zp: number) => number;
  readonly slope: number;
  readonly radius: number;
}

/** The depth where the side of the wall at the belt begins: no contour has a side nearer the front. */
const NEAR_SIDE_DEPTH = beltDepth(BELT_TURN_Z) + frontCap.beltCornerRadiusMm * Math.cos(BELT_SWEEP);

/**
 * A point of a tight contour. The face keeps the half-width of the drawn contour, but for the
 * little its corner begins off `FACE_END`. The corner arc lies over the rest of the drawn corner.
 * The side lies over the drawn side, and every contour has the same point of the side above a
 * point of the drawn one: where two contours both stand on the side they are one wall. So the
 * arc of a contour whose side begins farther back runs on over the drawn side to that place.
 */
function tightPoint(depth: number, zp: number, { face, slope, radius }: Tight): Pt {
  const angle = Math.atan(slope);
  const turnZ = turnAtZ(radius, angle);
  if (depth <= BLEND_DEPTH + 1e-9 && zp <= FACE_END) {
    const z = zp * (turnZ / FACE_END);
    return [face(z), z];
  }
  const turnDepth = face(turnZ);
  const sideDepth = turnDepth + radius * Math.cos(angle);
  const onSide = (at: number): number =>
    SIDE_DEPTH + ((at - NEAR_SIDE_DEPTH) / (SEAM - NEAR_SIDE_DEPTH)) * (SEAM - SIDE_DEPTH);
  const arcEnd = onSide(sideDepth);
  if (depth >= arcEnd) {
    const along = (depth - SIDE_DEPTH) / (SEAM - SIDE_DEPTH);
    return [NEAR_SIDE_DEPTH + along * (SEAM - NEAR_SIDE_DEPTH), HALF];
  }
  const from = cornerDepth(front, FACE_END);
  const turned = angle + ((depth - from) / (arcEnd - from)) * (Math.PI / 2 - angle);
  return [
    turnDepth + radius * (Math.cos(angle) - Math.cos(turned)),
    turnZ + radius * (Math.sin(turned) - Math.sin(angle)),
  ];
}

type Contour = (depth: number, zp: number, y: number) => Pt;

const drawn: Contour = (depth, zp) => [depth + drawnBow(zp), zp];
const belt: Contour = (depth, zp) =>
  tightPoint(depth, zp, {
    face: beltDepth,
    slope: Math.tan(BELT_SWEEP),
    radius: frontCap.beltCornerRadiusMm,
  });
const panes =
  (radius: number): Contour =>
  (depth, zp, y) => {
    const slope = paneSlope(y);
    const { end, endSlope } = paneEnd(slope, radius);
    const face = (z: number): number => paneDepth(z, slope, end);
    return tightPoint(depth, zp, { face, slope: endSlope, radius });
  };
const besidePanes = panes(frontCap.cornerRadiusMm);
const underRoof = panes(frontCap.roofCornerRadiusMm);

const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];

/**
 * Shares of the height over which the corner draws in, for `rows` rows of faces: the contour
 * changes by the same amount in every row, so the rows are lower where it changes fastest.
 */
export function flareShares(rows: number): number[] {
  return Array.from(
    { length: rows + 1 },
    (_, k) => 0.5 - Math.sin(Math.asin(1 - (2 * k) / rows) / 3),
  );
}

/** A share of the way between two heights, held to 0…1. */
const share = ([from, to]: readonly [number, number], y: number): number =>
  Math.min(1, Math.max(0, (y - from) / (to - from)));

/**
 * The contour as [depth, half-width] above a point of the drawn contour at a height. At the
 * height of the sill there are two: the wall below it and, with `above`, the wall above it.
 */
function contourAt(depth: number, zp: number, y: number, above: boolean): Pt {
  if (y < frontCap.sillMm || (y === frontCap.sillMm && !above)) {
    // the corner draws in along an S-curve, so the wall has no crease where it begins and ends
    const t = share(frontCap.tighten, y);
    return mix(drawn(depth, zp, y), belt(depth, zp, y), t * t * (3 - 2 * t));
  }
  const pane = besidePanes(depth, zp, y);
  if (y <= frontCap.brow[0]) return pane;
  return mix(pane, underRoof(depth, zp, y), share(frontCap.brow, y));
}

/**
 * Where the wall above the plan point (xp, zp) of the drawn contour stands in plan at the height
 * `y`, on the door side. Behind the seam of the front cap nothing moves. The sill is level: at
 * its height the wall below it is given, and with `above` the wall that begins there.
 */
export function capPlan(xp: number, zp: number, y: number, above = false): Pt {
  const depth = front.xMm - xp;
  if (depth >= SEAM) return [xp, zp];
  const [d, z] = contourAt(depth, zp, y, above);
  return [front.xMm - d, z];
}

/** The plan point the top of the wall and the roof edge stand on. */
export const capTop = (xp: number, zp: number): Pt => capPlan(xp, zp, Infinity);

const MIDDLE_STEP_MM = 30;
const SIDE_STEP_MM = 0.5;

/**
 * The drawn contour of the cap on the door side as a dense line, from the seam round the corner
 * to the axis. The middle has points too: there the cap is bowed and meets the middle pillar.
 */
export function capLine(): Pt[] {
  const [seam, ...corner] = planPieces().front;
  const line: Pt[] = seam === undefined ? [] : [seam];
  // the drawn side has no points of its own, and the corners of the upper contours run on over it
  const sidePieces = Math.ceil((SEAM - SIDE_DEPTH) / SIDE_STEP_MM);
  for (let k = 1; k < sidePieces; k += 1) {
    line.push([front.xMm - SEAM + ((SEAM - SIDE_DEPTH) * k) / sidePieces, HALF]);
  }
  // the line where the corners of the upper contours begin has a point of its own
  const turn = corner.findIndex(([, z]) => z < FACE_END);
  corner.splice(turn, 0, [front.xMm - cornerDepth(front, FACE_END), FACE_END]);
  line.push(...corner);
  for (let z = FLAT - MIDDLE_STEP_MM; z > PANE_FROM + 1; z -= MIDDLE_STEP_MM) {
    line.push([front.xMm, z]);
  }
  for (let k = 4; k >= 0; k -= 1) line.push([front.xMm, (PANE_FROM * k) / 4]);
  return line;
}

/** The heights of the four contours of the cap; the third is the contour of the panes. */
const CONTOUR_HEIGHTS = [frontCap.tighten[0], frontCap.sillMm, frontCap.brow[0], frontCap.brow[1]];
const PANES = 2;
/**
 * A bent pane turns little from edge to edge, so the limit of the turn alone would leave it one
 * flat face: across a pane a piece may turn this share of the limit.
 */
const PANE_TURN_SHARE = 1 / 3;

/** The four contours of the cap above a line of the drawn contour, point for point. */
export function capContours(line: readonly Pt[]): Pt[][] {
  return CONTOUR_HEIGHTS.map((y) => line.map(([x, z]) => capPlan(x, z, y)));
}

/**
 * Which points of a line of the drawn contour to keep for a level of quality: between two kept
 * points no contour of the cap turns more than `maxTurn` (a pane less, by `PANE_TURN_SHARE`) or
 * runs farther than `maxLength`, which may depend on the half-width.
 */
export function capStations(
  line: readonly Pt[],
  maxTurn: number,
  maxLength: (zp: number) => number,
): number[] {
  const contours = capContours(line);
  const kept = [0];
  const turn = contours.map(() => 0);
  const run = contours.map(() => 0);
  for (let i = 1; i < line.length - 1; i += 1) {
    const zp = nth(line, i)[1];
    const limit = maxLength(zp) + 1e-9;
    // the edge of the drawn flat middle and the beginning of the upper corners are lines of the cap
    let cut = zp === FLAT || zp === FACE_END;
    contours.forEach((contour, k) => {
      run[k] = (run[k] ?? 0) + distance(nth(contour, i - 1), nth(contour, i));
      turn[k] = (turn[k] ?? 0) + turnAt(contour, i);
      const next = distance(nth(contour, i), nth(contour, i + 1));
      const onPane = k === PANES && zp < FACE_END && zp > PANE_FROM;
      const most = onPane ? maxTurn * PANE_TURN_SHARE : maxTurn;
      if ((turn[k] ?? 0) >= most || (run[k] ?? 0) + next > limit) cut = true;
    });
    if (!cut) continue;
    kept.push(i);
    turn.fill(0);
    run.fill(0);
  }
  kept.push(line.length - 1);
  return kept;
}

/**
 * The line the roof edge of the cap is read from: the contour of the top of the wall from the
 * seam to the axis, and one point past the axis, so the edge on the axis points straight back.
 */
export function capEdgeLine(): Pt[] {
  const top = capLine().map(([x, z]) => capTop(x, z));
  const [x, z] = nth(top, top.length - 2);
  return [...top, [x, -z]];
}
