// Closed sections for the moulded housings and lenses fitted to the front cap.
import { nth, type Pt } from '../../core/curve';
import { openingOutline, roundedOpening, triangulate } from '../../core/holedGrid';
import type { MeshBuilder, Vec3 } from '../../core/meshBuilder';
import { add, cross, unit } from '../../core/sweep';

export type Face = (depth: number, point: Pt) => Vec3;

/** The face's local axes run right and up when seen from its outward normal. */
export function fittingFace(origin: Vec3, out: Vec3): Face {
  const right = unit(cross([0, 1, 0], out));
  const up = cross(out, right);
  return (depth, [u, v]) => add(add(add(origin, right, u), up, v), out, depth);
}

/** A counter-clockwise contour seen from the front of the fitting. */
export function roundedContour(
  [width, height]: Pt,
  radius: number,
  pieces: number,
  inset = 0,
): Pt[] {
  const span = {
    u0: -width / 2 + inset,
    u1: width / 2 - inset,
    v0: -height / 2 + inset,
    v1: height / 2 - inset,
  };
  const corner = Math.max(0.5, radius - inset);
  return openingOutline(roundedOpening(span, [corner, corner, corner, corner], pieces));
}

type Section = readonly Vec3[];

/** Join corresponding points of two counter-clockwise contours, with the rear section first. */
export function join(mesh: MeshBuilder, rear: Section, front: Section): void {
  for (let i = 0; i < rear.length; i += 1) {
    const j = (i + 1) % rear.length;
    mesh.quad(nth(rear, i), nth(rear, j), nth(front, j), nth(front, i));
  }
}

/** Connect a run of contours, leaving the two ends open. */
export function joinSections(mesh: MeshBuilder, sections: readonly Section[]): void {
  for (let i = 1; i < sections.length; i += 1) {
    join(mesh, nth(sections, i - 1), nth(sections, i));
  }
}

/** A rolled or stepped rim. Trace its cross section from the rear up the outside, then back. */
export function closedRim(mesh: MeshBuilder, sections: readonly Section[]): void {
  joinSections(mesh, sections);
  join(mesh, nth(sections, sections.length - 1), nth(sections, 0));
}

/** A moulding with a shallow crowned face, capped at the rear and front. */
export function cappedMolding(
  mesh: MeshBuilder,
  sections: readonly Section[],
  rearCentre: Vec3,
  frontCentre: Vec3,
): void {
  joinSections(mesh, sections);
  const rear = nth(sections, 0);
  const front = nth(sections, sections.length - 1);
  for (let i = 0; i < rear.length; i += 1) {
    const j = (i + 1) % rear.length;
    mesh.triangle(rearCentre, nth(rear, j), nth(rear, i));
    mesh.triangle(frontCentre, nth(front, i), nth(front, j));
  }
}

export function section(face: Face, depth: number, contour: readonly Pt[]): Vec3[] {
  return contour.map((point) => face(depth, point));
}

/** Small screw with a real recessed slot. Its head is just over the lens or clamp. */
export function slottedScrew(mesh: MeshBuilder, face: Face, depth: number, radius: number): void {
  const edge = (r: number): Pt[] =>
    Array.from({ length: 12 }, (_, i): Pt => {
      const angle = (i * Math.PI) / 6;
      return [r * Math.cos(angle), r * Math.sin(angle)];
    });
  const front = edge(radius - 0.5);
  const rim = edge(radius);
  const slot = roundedContour([2 * radius - 2, 1.5], 0.5, 2);
  const top = (point: Pt): Vec3 => face(depth, point);
  const bottom = (point: Pt): Vec3 => face(depth - 0.9, point);
  join(mesh, section(face, depth - 1.7, rim), section(face, depth - 0.9, rim));
  join(mesh, section(face, depth - 0.9, rim), section(face, depth, front));
  join(mesh, section(face, depth, slot), section(face, depth - 0.9, slot));
  for (const [a, b, c] of triangulate(front, [slot])) mesh.triangle(top(a), top(b), top(c));
  for (const [a, b, c] of triangulate(slot)) mesh.triangle(bottom(a), bottom(b), bottom(c));
  const centre = face(depth - 1.7, [0, 0]);
  for (let i = 0; i < rim.length; i += 1) {
    mesh.triangle(
      centre,
      face(depth - 1.7, nth(rim, (i + 1) % rim.length)),
      face(depth - 1.7, nth(rim, i)),
    );
  }
}
