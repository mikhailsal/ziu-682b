// Step tread from № 161 (1897121), and the bumper and towing attachments from [К] pp. 12–13,
// 27 and the side and three-quarter photographs (1692707, 1236372, 511640).
import { frontEnd } from '../../../data/index';
import type { Pt } from '../../core/curve';
import type { MeshBuilder, Vec3 } from '../../core/meshBuilder';
import type { PartMeshes } from '../../core/partMeshes';
import { circle, revolve, slab } from '../../core/sweep';

const { bumper } = frontEnd;
const SIDES = [1, -1] as const;
const STEP_REAR = -55;
const STEP_FRONT = -7;
const STEP_TOP = bumper.step.y[1] - 5;
const RIB_SPACING = 13;
const RIB_COUNT = 10;

function stepOutline(halfWidth: number, simple: boolean): Pt[] {
  const taper = 5;
  if (simple) {
    return [
      [STEP_REAR, -halfWidth],
      [STEP_FRONT, -halfWidth + 2 * taper],
      [STEP_FRONT, halfWidth - 2 * taper],
      [STEP_REAR, halfWidth],
    ];
  }
  return [
    [STEP_REAR, -halfWidth + taper],
    [STEP_REAR + taper, -halfWidth],
    [STEP_FRONT - taper, -halfWidth + taper],
    [STEP_FRONT, -halfWidth + 2 * taper],
    [STEP_FRONT, halfWidth - 2 * taper],
    [STEP_FRONT - taper, halfWidth - taper],
    [STEP_REAR + taper, halfWidth],
    [STEP_REAR, halfWidth - taper],
  ];
}

export function addBumperSteps(
  meshes: PartMeshes,
  frontAt: (z: number) => number,
  simple: boolean,
): void {
  const plate = meshes.mesh('steps', 'steel');
  const grip = meshes.mesh('tread', 'steel');
  const width = bumper.step.widthMm;
  const ribs = simple ? 5 : RIB_COUNT;
  const pitch = ((RIB_COUNT - 1) * RIB_SPACING) / (ribs - 1);
  for (const side of SIDES) {
    const centre = side * bumper.step.centreZMm;
    const x = frontAt(centre);
    const height = (along: number): number => STEP_TOP - 0.21 * (along - STEP_REAR);
    const place =
      (up: number) =>
      ([along, across]: Pt): Vec3 => [x + along, height(along) + up, centre + across];
    slab(plate, stepOutline(width / 2, simple), [], place(0), place(-5));
    const cleats = simple ? [centre] : SIDES.map((end) => centre + end * (width / 2 - 15));
    for (const z of cleats) {
      strip(
        plate,
        [
          [x - 53, 653],
          [x - 36, 653],
          [x - 36, 660],
          [x - 53, 665],
        ],
        z,
        simple ? width - 30 : 14,
      );
    }
    for (let rib = 0; rib < ribs; rib += 1) {
      const offset = (rib - (ribs - 1) / 2) * pitch;
      const bar: Pt[] = [
        [-52, offset - 4],
        [-11, offset + 3],
        [-11, offset + 6],
        [-52, offset - 1],
      ];
      slab(grip, bar, [], place(2), place(-0.4));
    }
  }
}

/** A side outline cut in steel of a given thickness across the vehicle. */
function strip(mesh: MeshBuilder, outline: readonly Pt[], z: number, width: number): void {
  slab(
    mesh,
    outline,
    [],
    ([x, y]) => [x, y, z + width / 2],
    ([x, y]) => [x, y, z - width / 2],
  );
}

const RAIL_REAR = 8030;
const RAIL_FRONT = 8310;
const RAIL_LOW = 393;
const RAIL_HIGH = RAIL_LOW + 40;
const EYE_ROOT = 8140;
const TUBE_MM = 2.5;
const M12 = 6;
const HEX_RADIUS = 19 / Math.sqrt(3);

/** A hollow lower rail of the front base truss, seen with the bumper removed ([К], fig. 3). */
function lowerRail(mesh: MeshBuilder, z: number, simple: boolean): void {
  const ring = (inset: number): Pt[] => [
    [z - 20 + inset, RAIL_LOW + inset],
    [z + 20 - inset, RAIL_LOW + inset],
    [z + 20 - inset, RAIL_HIGH - inset],
    [z - 20 + inset, RAIL_HIGH - inset],
  ];
  slab(
    mesh,
    ring(0),
    simple ? [] : [ring(TUBE_MM)],
    ([across, y]) => [RAIL_FRONT, y, across],
    ([across, y]) => [RAIL_REAR, y, across],
  );
}

/** The eyes are welded into the lower rail. The bore runs across the body. */
function addEye(mesh: MeshBuilder, z: number, segments: number): void {
  const { tow } = bumper;
  const [x, y] = tow.centre;
  const outer = circle(tow.eyeMm / 2, segments, [x, y]);
  const nose = [
    ...outer.slice(Math.round((7 * segments) / 12)),
    ...outer.slice(0, 1 + Math.round(segments / 6)),
  ];
  const profile: Pt[] = [...nose, [EYE_ROOT, RAIL_HIGH - 4], [EYE_ROOT, RAIL_LOW + 4]];
  const hole = circle(tow.holeMm / 2, segments, [x, y]);
  const place =
    (face: number) =>
    ([along, up]: Pt): Vec3 => {
      const neck = Math.max(0, Math.min(1, (along - EYE_ROOT) / (x - 33 - EYE_ROOT)));
      return [along, up, z + face * (tow.widthMm / 2 - 4 * (1 - neck))];
    };
  slab(mesh, profile, [hole], place(1), place(-1));
}

/** Bracket around the rail end; its two ears hold the rolled lips of the pressing. */
function addBracket(mesh: MeshBuilder, x: number, z: number, simple: boolean): void {
  if (simple) {
    // Use one web of the same width and retain the two overlaps with the pressed lips.
    strip(
      mesh,
      [
        [RAIL_FRONT - 120, RAIL_LOW - 4],
        [x - 54, bumper.bottomMm + 2],
        [x - 33, bumper.bottomMm + 2],
        [x - 10, bumper.creaseMm],
        [x - 43, bumper.topMm - 2],
        [x - 56, bumper.topMm - 2],
        [x - 29, bumper.creaseMm],
        [x - 52, 453],
        [RAIL_FRONT - 120, RAIL_HIGH + 4],
      ],
      z,
      52,
    );
    return;
  }
  const cheek: Pt[] = [
    [RAIL_FRONT - 120, RAIL_LOW - 4],
    [x - 58, RAIL_LOW - 4],
    [x - 54, bumper.bottomMm + 2],
    [x - 32, bumper.bottomMm + 2],
    [x - 19, 430],
    [x - 9, bumper.creaseMm],
    [x - 20, 606],
    [x - 43, bumper.topMm - 2],
    [x - 55, bumper.topMm - 2],
    [x - 39, 592],
    [x - 30, 518],
    [x - 52, 453],
    [RAIL_FRONT - 120, RAIL_HIGH + 4],
  ];
  for (const side of SIDES) strip(mesh, cheek, z + side * 23, 6);
  strip(
    mesh,
    [
      [x - 84, 493],
      [x - 10, 503],
      [x - 9, 520],
      [x - 84, 518],
    ],
    z,
    52,
  );
  strip(
    mesh,
    [
      [x - 54, 374],
      [x - 34, 374],
      [x - 34, 381],
      [x - 54, 381],
    ],
    z,
    52,
  );
  strip(
    mesh,
    [
      [x - 54, 647],
      [x - 39, 647],
      [x - 39, 654],
      [x - 54, 654],
    ],
    z,
    52,
  );
}

/** An M12×80 attachment bolt and nut ([К], p. 27); the outside shows a shallow head. */
function addBolt(mesh: MeshBuilder, x: number, z: number, simple: boolean): void {
  const origin: Vec3 = [x, 510, z];
  const axis = { origin, along: [1, 0, 0], side: [0, 1, 0] } as const;
  const profile: Pt[] = [
    [-82, 0],
    [-82, M12],
    [-80, M12],
    [-80, HEX_RADIUS],
    [-70, HEX_RADIUS],
    [-70, M12],
    [-2, M12],
    [-2, HEX_RADIUS],
    [3, HEX_RADIUS],
    [5, 8],
    [5, 0],
  ];
  const mobileProfile: Pt[] = [
    [-82, 0],
    [-82, M12],
    [-2, HEX_RADIUS],
    [5, 8],
    [5, 0],
  ];
  revolve(mesh, simple ? mobileProfile : profile, axis, 6);
}

export function addBumperMounts(
  meshes: PartMeshes,
  frontAt: (z: number) => number,
  round: number,
  simple: boolean,
): void {
  const rail = meshes.mesh('rail', 'steel');
  const bracket = meshes.mesh('brackets', 'steel');
  const eye = meshes.mesh('tow', 'steel');
  const bolts = meshes.mesh('bolts', 'steel');
  const segments = simple ? 12 : Math.max(16, Math.round(round / 8) * 4);
  const { zMm } = bumper.tow;
  const x = frontAt(zMm);
  for (const side of SIDES) {
    const z = side * zMm;
    lowerRail(rail, z, simple);
    addEye(eye, z, segments);
    addBracket(bracket, x, z, simple);
    addBolt(bolts, x, z, simple);
  }
  strip(
    rail,
    [
      [8183, RAIL_LOW - 2],
      [8223, RAIL_LOW - 2],
      [8223, RAIL_HIGH - 2],
      [8183, RAIL_HIGH - 2],
    ],
    0,
    2 * zMm + 60,
  );
}
