// The skirt, apron, glazing and brow are separate sections. An input station is a
// point on the plan of [Ч]. Only its first section follows that plan, with the central camber
// visible in 837876. All the dimensions below are in mm. Depth increases towards the saloon.
import { shellForm } from '../../data/index';
import { distance, nth, turnAt, type Pt } from '../core/curve';
import { cornerBlendFrom, cornerDepth, planPieces, wallScale } from './shellForm';

const { front, frontCap: shape, capSeamMm: seam, wall } = shellForm;
const half = wall.halfWidthMm;
const middle = front.flatHalfWidthMm;
const tangent = shape.returnFromMm;
const baseDepth = cornerDepth(front, tangent);
const pillar = shape.pillarHalfMm;
const span = tangent - pillar;
const chord = Math.tan((shape.veeDeg * Math.PI) / 180) * span;
const blend = cornerBlendFrom(front);
const sideDepth = cornerDepth(front, half) + shellForm.cornerBlendMm;

export const CAP_HEIGHTS = [...shape.tighten, ...shape.glazingTransition, ...shape.brow] as const;

type Section = (z: number) => number;

/** The correction and its slope vanish where the plan curve turns onto the side. */
function lowerCamber(z: number): number {
  if (z <= middle) return shape.bowMm * (z / middle) ** 2;
  const t = Math.min(1, (z - middle) / (blend - middle));
  return shape.bowMm * (1 - t) ** 2 * (1 + (2 * blend * t) / middle);
}

// The outer strip of the lower lip turns more sharply than the middle. A tangent
// cubic carries the shallow crown out past each lamp to the start of the corner.
const crown = shape.bowMm / middle ** 2;
const shoulder = shape.apronDepthMm - crown * tangent ** 2;
const shoulderWidth = tangent - middle;

export function apronDepth(z: number): number {
  const t = Math.max(0, z - middle) / shoulderWidth;
  return crown * z ** 2 + (shoulder * t ** 2 * (2 + t)) / 3;
}

export function apronSlope(z: number): number {
  const t = Math.max(0, z - middle) / shoulderWidth;
  return 2 * crown * z + (shoulder * t * (4 + 3 * t)) / (3 * shoulderWidth);
}

/**
 * A shallow bow with a stronger return towards the outer seal. The quadratic and the sixth power
 * both agree with the chord at the ends. Their weights make the pane stand out by exactly the
 * prescribed sag at mid-span at the sill. The sections narrow towards the roof. The pillar is round-nosed and tangent to both panes.
 */
function glazing(z: number, scale: number): number {
  const run = chord * scale;
  const curve = (shape.paneBendMm * scale) / (0.5 - (4 * 0.5 ** 2 + 0.5 ** 6) / 5);
  const slope = (run - curve) / span;
  if (z <= pillar) return (slope * z * z) / (2 * pillar);
  const t = (z - pillar) / span;
  return slope * (z - pillar / 2) + (curve * (4 * t ** 2 + t ** 6)) / 5;
}

/** The arc is tangent to the face at the window post and to the side at its other end. */
function postArc(face: Section) {
  const angle = Math.atan((face(tangent + 0.1) - face(tangent - 0.1)) / 0.2);
  const radius = (half - tangent) / (1 - Math.sin(angle));
  return { angle, radius, centre: face(tangent) + radius * Math.cos(angle) };
}

function roundedSection(face: Section, joint: number, depth: number, z: number): Pt {
  if (depth <= baseDepth + 1e-8) return [face(z), z];
  const { angle: a, radius, centre: end } = postArc(face);
  const u = (depth - baseDepth) / (seam - baseDepth);
  const station = shape.returnDatumMm + u * (joint - shape.returnDatumMm);
  if (station >= end) return [station, half];
  const angle =
    a + ((Math.PI / 2 - a) * (station - shape.returnDatumMm)) / (end - shape.returnDatumMm);
  return [end - radius * Math.cos(angle), half - radius * (1 - Math.sin(angle))];
}

function ease(t: number): number {
  return t * t * (3 - 2 * t);
}

function between(a: Pt, b: Pt, fraction: number): Pt {
  return [a[0] + fraction * (b[0] - a[0]), a[1] + fraction * (b[1] - a[1])];
}

/**
 * Carry the window post up to the roof. A separate, displaced arc over the glass
 * gives the silhouette two bends at the lamp (1461072 and 651969). Only the
 * inner face changes here. Match its depth and tangent to the existing arc.
 */
function makeHeader(): (glass: Pt) => Pt {
  const { radius, centre } = postArc((z) => glazing(z, wallScale(shape.brow[0])));
  const turn = (shape.browJoinDeg * Math.PI) / 180;
  const join = half - radius * (1 - Math.sin(turn));
  const target = centre - radius * Math.cos(turn) - shape.browReliefMm;
  const [from, to] = shape.browShoulderMm;
  // The difference of squared ramps adds a constant slope past the shoulder.
  // Its tangent there crosses zero halfway between the ends of the shoulder.
  const run = join - (from + to) / 2;
  const r = shape.browScaleMm;
  const bow = (z: number) => Math.hypot(z, r) - r;
  const slope = join / Math.hypot(join, r);
  const scale = (target - Math.tan(turn) * run) / (bow(join) - slope * run);
  const bend = (Math.tan(turn) - scale * slope) / (2 * (to - from));
  return ([depth, width]) => {
    if (width >= join) {
      // Cancel the central step on the post. Fade the correction only on the flat side.
      const t = (shape.postDepthMm - depth) / (shape.postDepthMm - centre);
      return [depth - shape.browReliefMm * Math.min(1, t), width];
    }
    const shoulder = Math.max(0, width - from) ** 2 - Math.max(0, width - to) ** 2;
    return [scale * bow(width) + bend * shoulder, width];
  };
}

const header = makeHeader();

function sectionAt(depth: number, z: number, y: number): Pt {
  const [low, high] = shape.tighten;
  const bottom: Pt = [depth + lowerCamber(z), z];
  const apron = roundedSection(apronDepth, seam, depth, z);
  const t = Math.max(0, Math.min(1, (y - low) / (high - low)));
  const lower = between(bottom, apron, ease(t));
  const [from, to] = shape.brow;
  const scale = wallScale(Math.min(y, from));
  const pane = (width: number): number => glazing(width, scale);
  const glass = roundedSection(pane, shape.postDepthMm, depth, z);
  const [start, end] = shape.glazingTransition;
  if (y < end) {
    const u = Math.max(0, (y - start) / (end - start));
    return between(lower, glass, ease(u));
  }
  if (y <= from) return glass;
  const brow = header(glass);
  const tBrow = Math.min(1, (y - from) / (to - from));
  return between(glass, brow, ease(tBrow));
}

export function capPlan(xp: number, zp: number, y: number): Pt {
  const depth = front.xMm - xp;
  if (depth > seam) return [xp, zp];
  const [d, z] = sectionAt(depth, zp, y);
  return [front.xMm - d, z];
}

export const capTop = (xp: number, zp: number): Pt => capPlan(xp, zp, Infinity);

/** Inverse of the blend in sectionAt, for equal changes of section over the height. */
export function flareShares(rows: number): number[] {
  return Array.from(
    { length: rows + 1 },
    (_, i) => 0.5 - Math.sin(Math.asin(1 - (2 * i) / rows) / 3),
  );
}

/** Sample the drawing right up to the seam, including the arc tangencies and both pillar edges. */
export function capLine(): Pt[] {
  const [edge, ...corner] = planPieces().front;
  const line: Pt[] = edge === undefined ? [] : [edge];
  const pieces = Math.ceil((seam - sideDepth) / 0.4);
  for (let i = 1; i < pieces; i += 1) {
    line.push([front.xMm - seam + ((seam - sideDepth) * i) / pieces, half]);
  }
  const cut = corner.findIndex(([, z]) => z < blend - 0.001);
  const samples: Pt[] = [];
  for (let z = tangent + 0.25; z < blend; z += 0.25)
    samples.unshift([front.xMm - cornerDepth(front, z), z]);
  for (let z = tangent; z >= tangent - 8; z -= 0.5)
    samples.push([front.xMm - cornerDepth(front, z), z]);
  const resume = corner.findIndex(([, z]) => z < tangent - 8.1);
  corner.splice(cut, resume - cut, ...samples);
  line.push(...corner);
  for (let z = middle - 20; z > pillar; z -= 20) line.push([front.xMm, z]);
  for (let i = 5; i >= 0; i -= 1) line.push([front.xMm, (pillar * i) / 5]);
  return line;
}

/** Sample both ends of each transition, including the lip over the bumper. */
const CONTOUR_HEIGHTS = [
  ...shape.tighten,
  shape.glazingTransition[1],
  shape.brow[0],
  shape.brow[1],
];
const PANES = 3;
/**
 * A bent pane turns little from edge to edge, so the limit of the turn alone would leave it one
 * flat face: across a pane a piece may turn this share of the limit.
 */
const PANE_TURN_SHARE = 1 / 3;

/** The contours of the cap above a line of the drawn contour, point for point. */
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
    const limit = Math.min(maxLength(zp), zp >= middle && zp < 1020 ? 80 : 210) + 1e-9;
    // the edge of the drawn flat middle and the beginning of the upper corners are lines of the cap
    let cut = zp === middle || zp === tangent || zp === pillar;
    contours.forEach((contour, k) => {
      run[k] = (run[k] ?? 0) + distance(nth(contour, i - 1), nth(contour, i));
      turn[k] = (turn[k] ?? 0) + turnAt(contour, i);
      const next = distance(nth(contour, i), nth(contour, i + 1));
      const onPane = k === PANES && zp < tangent && zp > pillar;
      const most = onPane ? maxTurn * PANE_TURN_SHARE : maxTurn * 0.8;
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
