// Bodies made by moving a closed profile: along a path of frames (a moulding, a bumper, a seal
// round a window) and round an axis (a lamp). Every body comes out closed.
import { nth, type Pt } from './curve';
import { signedArea, triangulate } from './holedGrid';
import type { MeshBuilder, Vec3 } from './meshBuilder';

/** A place of the path: where the origin of the profile stands and where its two axes point. */
export interface Frame {
  readonly origin: Vec3;
  /** The first axis of the profile, a unit vector. */
  readonly right: Vec3;
  /** The second axis of the profile, a unit vector. */
  readonly up: Vec3;
}

export const add = (a: Vec3, b: Vec3, t = 1): Vec3 => [
  a[0] + b[0] * t,
  a[1] + b[1] * t,
  a[2] + b[2] * t,
];

export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export function unit(a: Vec3): Vec3 {
  const length = Math.hypot(a[0], a[1], a[2]);
  if (length === 0) throw new RangeError('a direction without length');
  return [a[0] / length, a[1] / length, a[2] / length];
}

export function place(frame: Frame, [x, y]: Pt): Vec3 {
  return add(add(frame.origin, frame.right, x), frame.up, y);
}

export interface SweepOptions {
  /** The path returns to its start: no end caps. */
  readonly closed?: boolean;
}

/**
 * Sweeps a closed profile along the frames. The profile is counter-clockwise in its own axes when
 * the path runs towards the viewer, that is along `right × up`; frames whose axes are handed the
 * other way (a mirrored half) come out right too, because the faces follow the handedness.
 */
export function sweep(
  mesh: MeshBuilder,
  profile: readonly Pt[],
  frames: readonly Frame[],
  options: SweepOptions = {},
): void {
  const closed = options.closed === true;
  const spans = closed ? frames.length : frames.length - 1;
  const first = nth(frames, 0);
  const along = add(nth(frames, 1).origin, first.origin, -1);
  const normal = cross(first.right, first.up);
  const forward = normal[0] * along[0] + normal[1] * along[1] + normal[2] * along[2] >= 0;
  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3): void => {
    if (forward) mesh.quad(a, b, c, d);
    else mesh.quad(d, c, b, a);
  };
  for (let i = 0; i < spans; i += 1) {
    const from = nth(frames, i);
    const to = nth(frames, (i + 1) % frames.length);
    for (let k = 0; k < profile.length; k += 1) {
      const p = nth(profile, k);
      const q = nth(profile, (k + 1) % profile.length);
      quad(place(from, p), place(from, q), place(to, q), place(to, p));
    }
  }
  if (closed) return;
  const last = nth(frames, frames.length - 1);
  for (const [a, b, c] of triangulate(profile)) {
    // the profile is counter-clockwise seen against the path: that is the outside of the end cap
    if (forward) {
      mesh.triangle(place(last, a), place(last, b), place(last, c));
      mesh.triangle(place(first, a), place(first, c), place(first, b));
    } else {
      mesh.triangle(place(last, a), place(last, c), place(last, b));
      mesh.triangle(place(first, a), place(first, b), place(first, c));
    }
  }
}

/**
 * Turns an open profile round the first axis of a frame: points [along the axis, radius]. A point
 * of radius zero closes an end; the profile runs so that the outside is on its left.
 */
export function revolve(
  mesh: MeshBuilder,
  profile: readonly Pt[],
  axis: { readonly origin: Vec3; readonly along: Vec3; readonly side: Vec3 },
  segments: number,
): void {
  const other = cross(axis.along, axis.side);
  const at = ([a, r]: Pt, k: number): Vec3 => {
    const angle = (2 * Math.PI * (k % segments)) / segments;
    const out = add(add([0, 0, 0], axis.side, Math.cos(angle)), other, Math.sin(angle));
    return add(add(axis.origin, axis.along, a), out, r);
  };
  for (let k = 0; k < segments; k += 1) {
    for (let i = 0; i < profile.length - 1; i += 1) {
      const p = nth(profile, i);
      const q = nth(profile, i + 1);
      mesh.quad(at(p, k), at(p, k + 1), at(q, k + 1), at(q, k));
    }
  }
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * A plate cut to an outline, with holes: the outline is placed twice, on its near and on its far
 * face, and the two are joined by walls. Which way the outline runs and which way the placing
 * turns it is found here, so a mirrored placing comes out right.
 */
export function slab(
  mesh: MeshBuilder,
  outline: readonly Pt[],
  openings: readonly (readonly Pt[])[],
  near: (point: Pt) => Vec3,
  far: (point: Pt) => Vec3,
): void {
  const ccw = (ring: readonly Pt[]): readonly Pt[] =>
    signedArea(ring) >= 0 ? ring : [...ring].reverse();
  const contour = ccw(outline);
  const holes = openings.map(ccw);
  const [a, b, c] = nth(triangulate(contour, holes), 0);
  const facing = cross(sub(near(b), near(a)), sub(near(c), near(a)));
  const ccwOutside = dot(facing, sub(near(a), far(a))) > 0;
  const face = (p: Vec3, q: Vec3, r: Vec3): void => {
    if (ccwOutside) mesh.triangle(p, q, r);
    else mesh.triangle(p, r, q);
  };
  for (const [p, q, r] of triangulate(contour, holes)) {
    face(near(p), near(q), near(r));
    face(far(p), far(r), far(q));
  }
  const wall = (ring: readonly Pt[]): void => {
    for (let i = 0; i < ring.length; i += 1) {
      const p = nth(ring, i);
      const q = nth(ring, (i + 1) % ring.length);
      face(near(p), far(p), far(q));
      face(near(p), far(q), near(q));
    }
  };
  wall(contour);
  for (const hole of holes) wall([...hole].reverse());
}

/** Frames along a line in space for a profile that keeps its turn: a tube, a bracket. */
export function framesAlong(path: readonly Vec3[], first: Vec3): Frame[] {
  let right = first;
  return path.map((origin, i) => {
    const before = nth(path, Math.max(i - 1, 0));
    const after = nth(path, Math.min(i + 1, path.length - 1));
    const tangent = unit(sub(after, before));
    // the last frame's axis is carried on and squared to the new direction of the line
    const up = unit(cross(tangent, right));
    right = unit(cross(up, tangent));
    return { origin, right, up };
  });
}

/** A round profile of the radius in `pieces` sides, counter-clockwise. */
export function circle(radius: number, pieces: number, centre: Pt = [0, 0]): Pt[] {
  return Array.from({ length: pieces }, (_, k): Pt => {
    const angle = (2 * Math.PI * k) / pieces;
    return [centre[0] + radius * Math.cos(angle), centre[1] + radius * Math.sin(angle)];
  });
}

/** A flat face of three or four corners turned so that it looks along `towards`. */
export function facing(mesh: MeshBuilder, corners: readonly Vec3[], towards: Vec3): void {
  const [a, b, c, d] = [nth(corners, 0), nth(corners, 1), nth(corners, 2), corners[3]];
  // a ring that shares a point with its neighbour gives a triangle: the normal is read off a wide corner
  const normal = add(
    cross(sub(b, a), sub(c, a)),
    d === undefined ? [0, 0, 0] : cross(sub(c, a), sub(d, a)),
  );
  const front = dot(normal, towards) >= 0;
  if (d === undefined) mesh.triangle(a, front ? b : c, front ? c : b);
  else if (front) mesh.quad(a, b, c, d);
  else mesh.quad(a, d, c, b);
}
