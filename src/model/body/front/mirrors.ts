// The outer mirrors (catalogue part body.mirrors): two, one on each corner post of the front. The
// drawing has none; the width over them is the book's, the head and the bracket are read from the
// photographs.
import { frontEnd, param } from '../../../data/index';
import type { BuiltPart, PartBuilder } from '../../core/builtPart';
import type { Pt } from '../../core/curve';
import { openingOutline, roundedOpening } from '../../core/holedGrid';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { add, circle, framesAlong, slab, sweep } from '../../core/sweep';
import { DENSITY } from './layout';
import { FrontSurface } from './surface';

export const MIRRORS_ID = 'body.mirrors';

const { mirror } = frontEnd;
/** The clamp stands this far off the post, and the tube ends in the back of the head. */
const CLAMP_REACH_MM = 45;
/** How far in front of the back of the head the tube runs before it turns into it. */
const STAND_OFF_MM = 30;
const RIM_MM = 9;

function head(inset: number, pieces: number): Pt[] {
  const [width, height] = mirror.headMm;
  const span = {
    u0: -width / 2 + inset,
    u1: width / 2 - inset,
    v0: -height / 2 + inset,
    v1: height / 2 - inset,
  };
  const radius = mirror.headCornerMm - inset;
  return openingOutline(roundedOpening(span, [radius, radius, radius, radius], pieces));
}

export const buildMirrors: PartBuilder = (quality): BuiltPart => {
  const density = DENSITY[quality];
  const meshes = new PartMeshes();
  const surface = new FrontSurface();
  const outerEdge = param('body.width-mirrors').value / 2;
  for (const side of [1, -1] as const) {
    const run = surface.runAt(side * mirror.clampZ);
    const post = surface.wall(run, mirror.clampY);
    const out = surface.normal(run, mirror.clampY);
    const centreZ = side * (outerEdge - mirror.headMm[0] / 2);
    const faceX = post[0] + 10;
    const place =
      (x: number) =>
      ([u, v]: Pt): Vec3 => [x, mirror.centreY + v, centreZ + u];
    const back = faceX + mirror.headThickMm;
    slab(meshes.mesh('case', 'paint'), head(0, density.corner), [], place(faceX), place(back));
    slab(
      meshes.mesh('glass', 'mirror'),
      head(RIM_MM, density.corner),
      [],
      place(faceX - 2),
      place(faceX),
    );
    // from the post out, under the middle of the head, up and into its back
    const low = mirror.centreY - mirror.dropMm;
    const stand = back + STAND_OFF_MM;
    const path: Vec3[] = [
      add(post, out, -6),
      add(post, out, CLAMP_REACH_MM),
      [stand, low, centreZ],
      [stand, mirror.centreY - 6, centreZ],
      [back - 4, mirror.centreY, centreZ],
    ];
    const tube = circle(mirror.tubeMm / 2, Math.max(8, density.round / 4));
    sweep(meshes.mesh('bracket', 'steel'), tube, framesAlong(path, [0, 1, 0]));
  }
  return { id: MIRRORS_ID, layer: 'equipment', fixed: meshes.build() };
};
