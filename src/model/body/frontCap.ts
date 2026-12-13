// The skirt, apron, glazing and brow are separate sections. An input station is a
// point on the plan of [Ч]. Only its first section follows that plan, with the central camber
// visible in 837876. All the dimensions below are in mm. Depth increases towards the saloon.
import { SAGITTA_SECTIONS, shellForm } from '../../data/index';
import { distance, nth, turnAt, type Pt } from '../core/curve';
import { cornerBlendFrom, cornerDepth, planPieces, wallScale } from './shellForm';

const { front, frontCap: shape, capSeamMm: seam, wall } = shellForm;
const half = wall.halfWidthMm;
const middle = front.flatHalfWidthMm;
const tangent = shape.returnFromMm;
const baseDepth = cornerDepth(front, tangent);
const pillar = shape.pillarHalfMm;
const span = tangent - pillar;

const blend = cornerBlendFrom(front);
const sideDepth = cornerDepth(front, half) + shellForm.cornerBlendMm;

export const CAP_HEIGHTS = [
  ...shape.tighten,
  ...shape.glazingTransition,
  shape.outerBrowStartMm,
  ...shape.brow,
] as const;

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

// Decompose the horizontal section into the centre tangent, a gentle bow and
// a faster return to the post. Fix the two coefficients by the two measured
// stations: the chord at 1100 mm and the outer tangent at the end of the pane.
const station = SAGITTA_SECTIONS.endChordHalfWidthMm;
const innerRun = station - pillar;
const checkFraction = innerRun / span;
const centreSlope = shape.paneSlope;
const power = shape.paneReturnPower;
const bowDepth = shape.paneDepthMm - centreSlope * (tangent - pillar / 2);
const innerBow =
  (Math.tan((shape.veeDeg * Math.PI) / 180) * innerRun -
    centreSlope * (station - pillar / 2) -
    bowDepth * checkFraction ** power) /
  (checkFraction ** 2 - checkFraction ** power);

/** The vertical crown dies away at both posts. Weight it towards the shoulder.
 * Using the rounded nose's distance keeps the tangent continuous at the central seal. */
function glazing(z: number, scale: number, bend = 0): number {
  const distance = z <= pillar ? z ** 2 / (2 * pillar) : z - pillar / 2;
  const u = Math.max(0, z - pillar) / span;
  const s = distance / (tangent - pillar / 2);
  const depth = centreSlope * distance + innerBow * u ** 2 + (bowDepth - innerBow) * u ** power;
  const crownWeight = 4 * s * (1 - s) * (0.37 + 1.06 * s + 0.25 * s ** 2);
  return scale * (depth - bend * crownWeight);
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

const topPane: Section = (width) => glazing(width, wallScale(shape.brow[0]));

/**
 * The panel above the panes stays close to the sides of the flat sign on
 * both oblique views. Past each jamb it bends away towards the lamp, then
 * rounds into the post. Each change of curvature preserves the tangent.
 */
function makeHeader(): (glass: Pt) => Pt {
  const [from, to] = shape.browTurnMm;
  const outer = shape.browShoulderMm;
  const bow = shape.browBowMm / from ** 2;
  const { angle } = postArc(topPane);
  // After the first turn the additional slope is constant. Solve for that
  // slope and the final curvature from the depth and tangent at the post.
  const depth = topPane(tangent) - bow * tangent ** 2;
  const slope = Math.tan(angle) - 2 * bow * tangent;
  const run = (tangent - outer) / 2;
  const lean = (depth - slope * run) / (tangent - (from + to) / 2 - run);
  const bend = (slope - lean) / (2 * (tangent - outer));
  const after = (z: number, start: number) => Math.max(0, z - start) ** 2;
  return ([x, z]) => {
    if (z >= tangent) return [x, z];
    const turn = (after(z, from) - after(z, to)) / (2 * (to - from));
    return [bow * z ** 2 + lean * turn + bend * after(z, outer), z];
  };
}

const header = makeHeader();

function transition(value: number, from: number, to: number): number {
  return ease(Math.min(1, Math.max(0, (value - from) / (to - from))));
}

// Start the change of lean at the outside, but retain one continuous pane
// section across the top bead until the opening meets the header (511640).
function upperSection(glass: Pt, depth: number, z: number, y: number): Pt {
  const [start, end] = shape.brow;
  const brow = header(roundedSection(topPane, shape.postDepthMm, depth, z));
  const [x, width] = between(glass, brow, transition(y, ...shape.paneBlendMm));
  const centre = transition(y, start, end);
  const early = transition(y, shape.outerBrowStartMm, end);
  const across = transition(z, ...shape.outerBrowSpanMm);
  return [x + shape.browReliefMm * across * (early - centre), width];
}

function sectionAt(depth: number, z: number, y: number): Pt {
  const [low, high] = shape.tighten;
  const bottom: Pt = [depth + lowerCamber(z), z];
  const apron = roundedSection(apronDepth, seam, depth, z);
  const t = Math.max(0, Math.min(1, (y - low) / (high - low)));
  const lower = between(bottom, apron, ease(t));
  const scale = wallScale(Math.min(y, shape.brow[0]));
  const [start, end] = shape.glazingTransition;
  // Keep the tangent at the sill, but do not extend the windscreen's vertical
  // parabola down the whole pressing. On the oblique views of 425 the cheek
  // behind the headlamp is nearly upright. The return dies out above the seat.
  const paneHeight = shape.brow[1] - end;
  const offset = Math.min(paneHeight, y - end);
  const v = (offset / paneHeight) * Math.exp(Math.min(0, offset) / shape.sillRunoutMm);
  const bend = shape.paneCrownMm * 4 * v * (1 - v);
  const pane = (width: number): number => glazing(width, scale, bend);
  const glass = roundedSection(pane, shape.postDepthMm, depth, z);
  if (y < end) {
    const u = Math.max(0, (y - start) / (end - start));
    return between(lower, glass, ease(u));
  }
  return y <= shape.outerBrowStartMm ? glass : upperSection(glass, depth, z, y);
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
  shape.outerBrowStartMm,
  shape.brow[0],
  shape.brow[1],
];
const PANES = 3;
/**
 * The inner area of the pane turns very little. Use a tighter angular step there.
 * The outer return is already subdivided by the pressing and the roof roll.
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
    // Follow the roof arch too. A shallow plan turn can still give a long
    // straight facet in the outline of an oblique view above the lamp.
    const step = zp >= 940 && maxTurn < 0.1 ? 7 : Infinity;
    const limit = Math.min(maxLength(zp), step, zp >= middle && zp < 1020 ? 80 : 210) + 1e-9;
    // the edge of the drawn flat middle and the beginning of the upper corners are lines of the cap
    let cut = zp === middle || zp === tangent || zp === pillar;
    contours.forEach((contour, k) => {
      run[k] = (run[k] ?? 0) + distance(nth(contour, i - 1), nth(contour, i));
      turn[k] = (turn[k] ?? 0) + turnAt(contour, i);
      const next = distance(nth(contour, i), nth(contour, i + 1));
      const onPane = k === PANES && zp < 965 && zp > pillar;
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
