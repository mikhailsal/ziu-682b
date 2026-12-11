// The lamps of the front end (catalogue part body.marker-lamps; the rear lamps come with the
// outer details): the sidelight with the turn indicator under each headlamp, the marker lamp at
// each corner of the roof and the turn repeater on each side behind the corner. Each is a box
// with rounded corners that stands on the skin, a lens in its rim.
import { frontEnd, shellForm } from '../../../data/index';
import type { BuiltPart, PartBuilder } from '../../core/builtPart';
import type { Pt } from '../../core/curve';
import { openingOutline, roundedOpening } from '../../core/holedGrid';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { add, cross, slab, unit } from '../../core/sweep';
import { DENSITY, type Box } from './layout';
import { FrontSurface } from './surface';

export const MARKER_LAMPS_ID = 'body.marker-lamps';

const { lamps } = frontEnd;

/** How far the rim goes behind the skin, so a curved wall leaves no gap under it. */
const SUNK_MM = 6;
/** The lens lies this far under the front of the rim and reaches this far under its edge. */
const LENS_BACK_MM = 3;
const LENS_UNDER_RIM_MM = 1;
const LENS_THICK_MM = 6;

/** The outline of a lamp drawn in by `inset`, about its centre: [across, up]. */
function outline(size: Pt, inset: number, pieces: number): Pt[] {
  const [width, height] = size;
  const span = {
    u0: -width / 2 + inset,
    u1: width / 2 - inset,
    v0: -height / 2 + inset,
    v1: height / 2 - inset,
  };
  const radius = Math.max(lamps.cornerMm - inset, 1);
  return openingOutline(roundedOpening(span, [radius, radius, radius, radius], pieces));
}

interface Lamp {
  /** The middle of the lamp on the skin and the way out of the body there. */
  readonly origin: Vec3;
  readonly out: Vec3;
  readonly size: Pt;
  readonly proudMm: number;
}

function addLamp(lamp: Lamp, pieces: number, meshes: PartMeshes): void {
  const { origin, out } = lamp;
  const right = unit(cross(out, [0, 1, 0]));
  const up = cross(right, out);
  const place =
    (depth: number) =>
    ([u, v]: Pt): Vec3 =>
      add(add(add(origin, right, u), up, v), out, depth);
  const rim = lamps.rimMm;
  const front = lamp.proudMm;
  slab(
    meshes.mesh('rim', 'aluminium'),
    outline(lamp.size, 0, pieces),
    [outline(lamp.size, rim, pieces)],
    place(front),
    place(-SUNK_MM),
  );
  const face = front - LENS_BACK_MM;
  const lens = outline(lamp.size, rim - LENS_UNDER_RIM_MM, pieces);
  slab(meshes.mesh('lens', 'lamp'), lens, [], place(face), place(face - LENS_THICK_MM));
}

/**
 * The run of the door side at which the wall at the height `y` first passes a mark: the wall
 * changes its contour with the height, so the place is found on the wall itself.
 */
function runWhere(surface: FrontSurface, y: number, passed: (at: Vec3) => boolean): number {
  let [low, high] = [0, surface.runAtX(shellForm.front.xMm - shellForm.capSeamMm)];
  for (let i = 0; i < 40; i += 1) {
    const middle = (low + high) / 2;
    if (passed(surface.wall(middle, y))) high = middle;
    else low = middle;
  }
  return (low + high) / 2;
}

const middle = ([from, to]: readonly [number, number]): number => (from + to) / 2;

/** A lamp of the front view: it stands where the wall is seen at the middle of its box. */
function onFront(surface: FrontSurface, side: 1 | -1, box: Box, proudMm: number): Lamp {
  const y = middle(box.y);
  const run = side * runWhere(surface, y, (at) => at[2] >= middle(box.z));
  return {
    origin: surface.wall(run, y),
    out: surface.normal(run, y),
    size: [box.z[1] - box.z[0], box.y[1] - box.y[0]],
    proudMm,
  };
}

/** The repeater: behind the cap the side wall runs straight along the body. */
function onSide(surface: FrontSurface, side: 1 | -1): Lamp {
  const { x, y, proudMm } = lamps.repeater;
  const seam = surface.runAtX(shellForm.front.xMm - shellForm.capSeamMm);
  const height = middle(y);
  const [, , z] = surface.wall(seam, height);
  const [, , above] = surface.wall(seam, y[1]);
  const [, , below] = surface.wall(seam, y[0]);
  const [, rise, lean] = unit([0, y[1] - y[0], above - below]);
  return {
    origin: [middle(x), height, side * z],
    // square to the wall, which leans as its section does
    out: [0, -lean, side * rise],
    size: [x[1] - x[0], y[1] - y[0]],
    proudMm,
  };
}

export const buildMarkerLamps: PartBuilder = (quality): BuiltPart => {
  const surface = new FrontSurface();
  const meshes = new PartMeshes();
  const pieces = Math.max(2, DENSITY[quality].corner / 2);
  for (const side of [1, -1] as const) {
    const all = [
      onFront(surface, side, lamps.side, lamps.side.proudMm),
      onFront(surface, side, lamps.marker, lamps.marker.proudMm),
      onSide(surface, side),
    ];
    for (const lamp of all) addLamp(lamp, pieces, meshes);
  }
  return { id: MARKER_LAMPS_ID, layer: 'equipment', fixed: meshes.build() };
};
