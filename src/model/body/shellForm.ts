// The shape of the body shell as functions of the data (plan, section 7.1). Millimetres of the
// project frame: X forward from the rear axle, Y up from the road, Z to the door side.
//
// The shell is the body cut out of three shapes: the plan contour swept along the transverse
// profile of the side, the roof arch that runs the whole length, and the skirt line below.
// So the front view shows the cross contour, the side view shows the roof line, both ends and
// the skirt, and a horizontal cut below the belt shows the plan contour.
import { formCurve, shellForm, type ShellEnd } from '../../data/index';
import { monotoneCubic, nth, quadraticBezier, type Pt } from '../core/curve';

const { roof, wall, rear, front, lean } = shellForm;

/** Height of the roof above the road at the distance `z` from the plane of symmetry. */
export function roofHeight(z: number): number {
  const across = Math.abs(z);
  const t = across / roof.gutterHalfWidthMm;
  return (
    roof.apexHeightMm -
    (across * across) / (2 * roof.mainRadiusMm) -
    roof.shoulderDropMm * t ** roof.shoulderPower -
    roof.gutterDropMm * t ** roof.gutterPower
  );
}

/** The gutter: where the roof meets the side. */
export const GUTTER_HEIGHT = roofHeight(roof.gutterHalfWidthMm);

const WALL_LEAN =
  (wall.halfWidthMm - roof.gutterHalfWidthMm) /
  (GUTTER_HEIGHT - wall.beltHeightMm) /
  wall.halfWidthMm;

const SKIRT_LEAN =
  wall.skirtInsetMm / (wall.skirtShoulderMm - wall.skirtDatumMm) / wall.halfWidthMm;

/** Fraction of the full width at height y. The raised ends of the skirt stop on
 * the same inclined panel. Above the gutter the caps continue up to the roof. */
export function wallScale(y: number): number {
  if (y < wall.skirtShoulderMm) return 1 - SKIRT_LEAN * (wall.skirtShoulderMm - y);
  return y <= wall.beltHeightMm ? 1 : 1 - WALL_LEAN * (y - wall.beltHeightMm);
}

/** The height where the wall that stands on the plan point of half-width `zp` meets the roof. */
export function roofMeetsWall(zp: number): number {
  if (zp >= wall.halfWidthMm) return GUTTER_HEIGHT;
  let low = GUTTER_HEIGHT;
  let high: number = roof.apexHeightMm;
  for (let i = 0; i < 60; i += 1) {
    const middle = (low + high) / 2;
    if (roofHeight(zp * wallScale(middle)) > middle) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** The lean of an end fades out along the side, where sliding along the body changes nothing. */
const LEAN_FADE_MM = 1500;

/** How far the wall above the plan point `xp` is shifted along the body at the height `y`. */
export function endLean(xp: number, y: number): number {
  const near = (distance: number): number =>
    1 - smoothstep(shellForm.capSeamMm, shellForm.capSeamMm + LEAN_FADE_MM, distance);
  const rearShift = lean.rear.slope * Math.max(0, y - lean.rear.fromHeightMm);
  const [from, to] = shellForm.frontCap.brow;
  const relief =
    y < from
      ? Math.max(0, (y - wall.beltHeightMm) / (from - wall.beltHeightMm))
      : 1 - smoothstep(from, to, y);
  const frontShift =
    lean.front.slope * Math.max(0, y - lean.front.fromHeightMm) +
    shellForm.frontCap.browReliefMm * relief;
  return rearShift * near(xp - rear.xMm) + frontShift * near(front.xMm - xp);
}

/** Height of the lower edge of the body above the road at a place along the body. */
export const skirtHeight = monotoneCubic(formCurve('skirt-line').points);

/** How far a corner of the drawn plan falls back at the half-width `z`. */
export function cornerDepth(end: ShellEnd, z: number): number {
  const d = Math.max(0, z - end.flatHalfWidthMm);
  const [c2, c3, c4] = end.depth;
  return c2 * d * d + c3 * d ** 3 + c4 * d ** 4;
}

const CORNER_STEP_MM = 4;

/** The half-width where the fitted curve of a corner gives way to the blend into the side. */
export function cornerBlendFrom(end: ShellEnd): number {
  const half = wall.halfWidthMm;
  const slopeAtSide = (cornerDepth(end, half) - cornerDepth(end, half - 0.01)) / 0.01;
  return half - shellForm.cornerBlendMm / Math.hypot(slopeAtSide, 1);
}

/**
 * A corner in plan from the flat middle of an end to the straight side, as points [depth, z]:
 * the fitted curve, then a short blend into the side in place of the drawn crease.
 */
function cornerLine(end: ShellEnd): Pt[] {
  const half = wall.halfWidthMm;
  const blendFrom = cornerBlendFrom(end);
  const line: Pt[] = [];
  const pieces = Math.ceil((blendFrom - end.flatHalfWidthMm) / CORNER_STEP_MM);
  for (let k = 0; k <= pieces; k += 1) {
    const z = end.flatHalfWidthMm + ((blendFrom - end.flatHalfWidthMm) * k) / pieces;
    line.push([cornerDepth(end, z), z]);
  }
  const start = nth(line, line.length - 1);
  const slope = (cornerDepth(end, blendFrom) - cornerDepth(end, blendFrom - 0.01)) / 0.01;
  const control: Pt = [start[0] + slope * (half - blendFrom), half];
  const finish: Pt = [cornerDepth(end, half) + shellForm.cornerBlendMm, half];
  // On the front this short arc also parametrises the tight return beside each pane.
  return [...line, ...quadraticBezier(start, control, finish, end === front ? 96 : 32).slice(1)];
}

/** Three pieces of the plan contour on the door side, each as points [x, z] from rear to front. */
export interface PlanPieces {
  /** From the edge of the flat middle of the rear, round the corner, to the seam of the rear cap. */
  readonly rear: Pt[];
  /** The straight side between the two seams, with a point wherever the skirt line turns. */
  readonly side: Pt[];
  /** From the seam of the front cap round the corner to the edge of the flat middle of the front. */
  readonly front: Pt[];
}

/** The lower edge of the side is straight between the points of the skirt line, so each gets a station. */
function skirtBreaks(from: number, to: number): Pt[] {
  return formCurve('skirt-line')
    .points.filter(([x]) => x > from + 1 && x < to - 1)
    .map(([x]): Pt => [x, wall.halfWidthMm]);
}

export function planPieces(): PlanPieces {
  const half = wall.halfWidthMm;
  const rearSeam: Pt = [rear.xMm + shellForm.capSeamMm, half];
  const frontSeam: Pt = [front.xMm - shellForm.capSeamMm, half];
  const rearCorner = cornerLine(rear).map(([depth, z]): Pt => [rear.xMm + depth, z]);
  const frontCorner = cornerLine(front).map(([depth, z]): Pt => [front.xMm - depth, z]);
  return {
    rear: [...rearCorner, rearSeam],
    side: [rearSeam, ...skirtBreaks(rearSeam[0], frontSeam[0]), frontSeam],
    front: [frontSeam, ...frontCorner.reverse()],
  };
}
