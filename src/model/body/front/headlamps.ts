// The headlamps (catalogue part body.headlamps): two round lamps ФГ-122 on the floors of the
// stamped recesses of the mask. Each is a lens in a black rim, with the body of the lamp behind.
import { frontEnd } from '../../../data/index';
import type { BuiltPart, PartBuilder } from '../../core/builtPart';
import type { Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { revolve } from '../../core/sweep';
import { FrontLayout } from './layout';
import { recessFloorX } from './mask';

export const HEADLAMPS_ID = 'body.headlamps';

const { headlamp } = frontEnd;

/** How far the rim stands off the floor of the recess, and how far the lens bulges out of it. */
const RIM_MM = 20;
const BULGE_MM = 14;
const BODY_MM = 90;

/** The rim: a ring round the lens, [along the axis, radius], closed. */
function rimProfile(): Pt[] {
  const outer = headlamp.bezelMm / 2;
  const inner = headlamp.lensMm / 2;
  return [
    [0, inner - 2],
    [0, outer],
    [RIM_MM - 6, outer],
    [RIM_MM, outer - 6],
    [RIM_MM, inner + 2],
    [RIM_MM - 5, inner - 2],
    [0, inner - 2],
  ];
}

/** The lens: a flat back inside the rim and a shallow dome, from the axis out and back to it. */
function lensProfile(rows: number): Pt[] {
  const radius = headlamp.lensMm / 2;
  const base = RIM_MM - 5;
  const dome = Array.from({ length: rows + 1 }, (_, k): Pt => {
    const angle = (Math.PI / 2) * (k / rows);
    return [base + BULGE_MM * Math.sin(angle), radius * Math.cos(angle)];
  });
  return [[2, 0], [2, radius], ...dome];
}

const BODY_PROFILE: readonly Pt[] = [
  [-BODY_MM, 0],
  [-BODY_MM, 62],
  [-BODY_MM + 30, 80],
  [-2, 80],
  [-2, 0],
];

export const buildHeadlamps: PartBuilder = (quality): BuiltPart => {
  const layout = new FrontLayout(quality);
  const meshes = new PartMeshes();
  const sides = layout.density.round;
  const floorX = recessFloorX(layout);
  for (const side of [1, -1] as const) {
    const origin: Vec3 = [floorX, headlamp.centre[1], side * headlamp.centre[0]];
    const axis = { origin, along: [1, 0, 0], side: [0, 1, 0] } as const;
    revolve(meshes.mesh('rim', 'rubber'), rimProfile(), axis, sides);
    revolve(meshes.mesh('lens', 'lamp'), lensProfile(Math.max(3, sides / 8)), axis, sides);
    revolve(meshes.mesh('body', 'steel'), BODY_PROFILE, axis, sides);
  }
  return { id: HEADLAMPS_ID, layer: 'equipment', fixed: meshes.build() };
};
