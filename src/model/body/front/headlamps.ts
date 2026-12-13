// ФГ-122 headlamps. Photographs 1897121 and 2078334 show the black rolled bezel,
// its narrow bright retaining edge and the fluted glass with a horizontal division.
import { frontEnd, type NicheForm } from '../../../data/index';
import type { BuiltPart, PartBuilder } from '../../core/builtPart';
import { nth, type Pt } from '../../core/curve';
import type { MeshBuilder, Vec3 } from '../../core/meshBuilder';
import { PartMeshes } from '../../core/partMeshes';
import { revolve } from '../../core/sweep';
import { FrontLayout } from './layout';

export const HEADLAMPS_ID = 'body.headlamps';

const { headlamp } = frontEnd;
const GLASS_RADIUS = headlamp.lensMm / 2;
const BEZEL_RADIUS = headlamp.bezelMm / 2;
export const GLASS_EDGE_MM = 22;
const GLASS_CROWN_MM = 7;

const BEZEL: readonly Pt[] = [
  [0, 82],
  [0, BEZEL_RADIUS - 3],
  [3, BEZEL_RADIUS],
  [8, BEZEL_RADIUS],
  [17, BEZEL_RADIUS - 4],
  [23, 96],
  [25, 91],
  [24, 88],
  [20, 85],
  [0, 82],
];

const RETAINER: readonly Pt[] = [
  [18, 84],
  [19, 88],
  [23, 91.5],
  [25, 89.5],
  [24.5, 86.5],
  [22, 84],
  [18, 84],
];

const REAR_SHELL: readonly Pt[] = [
  [-61, 0],
  [-61, 42],
  [-55, 54],
  [-32, 72],
  [-9, 83],
  [2, 83],
  [2, 79],
  [-8, 79],
  [-32, 68],
  [-51, 51],
  [-57, 40],
  [-57, 0],
];

const REFLECTOR: readonly Pt[] = [
  [-37, 0],
  [-37, 17],
  [-32, 32],
  [-23, 50],
  [-12, 65],
  [2, 75],
  [16, 84],
  [19, 84],
  [18, 82],
  [4, 74],
  [-9, 63],
  [-20, 49],
  [-28, 31],
  [-32, 17],
  [-33, 0],
];

const MOBILE_BEZEL: readonly Pt[] = [
  [0, 82],
  [0, BEZEL_RADIUS],
  [9, BEZEL_RADIUS],
  [24, 92],
  [24, 86],
  [18, 84],
  [0, 82],
];

const MOBILE_REFLECTOR: readonly Pt[] = [
  [-37, 0],
  [-22, 57],
  [19, 84],
  [18, 82],
  [-21, 54],
  [-33, 0],
];

const MOBILE_SHELL: readonly Pt[] = [
  [-61, 0],
  [-42, 63],
  [-8, 82],
  [2, 82],
  [-10, 78],
  [-53, 0],
];

const MOBILE_GLASS: readonly Pt[] = [
  [GLASS_EDGE_MM - 5, 0],
  [GLASS_EDGE_MM, GLASS_RADIUS],
  [GLASS_EDGE_MM + 4, 63],
  [GLASS_EDGE_MM + 9, 0],
];

/**
 * In the tray the lamp stands on the floor behind its seat: the body between the two is the
 * flank of the black can of 2078334, 2078335 and 511640.
 */
const CAN_BACK = headlamp.tray.floorXMm - headlamp.seatXMm;
const CAN: readonly Pt[] = [
  [CAN_BACK, headlamp.socketRadiusMm],
  [CAN_BACK, BEZEL_RADIUS - 3],
  [0, BEZEL_RADIUS - 3],
  [0, headlamp.socketRadiusMm],
  [CAN_BACK, headlamp.socketRadiusMm],
];

function addMobileHeadlamp(meshes: PartMeshes, origin: Vec3): void {
  const axis = { origin, along: [1, 0, 0], side: [0, 1, 0] } as const;
  revolve(meshes.mesh('rim', 'rubber'), MOBILE_BEZEL, axis, 12);
  revolve(meshes.mesh('reflector', 'reflector'), MOBILE_REFLECTOR, axis, 12);
  revolve(meshes.mesh('body', 'steel'), MOBILE_SHELL, axis, 8);
  revolve(meshes.mesh('lens', 'lamp-glass'), MOBILE_GLASS, axis, 12);
}

/** Chord levels of the lens. Close rows around the centre form a broad horizontal prism. */
const PRISM_ROWS = [-1, -0.78, -0.51, -0.19, -0.08, -0.035, 0.045, 0.19, 0.51, 0.78, 1];

function lensPoint(origin: Vec3, column: number, columns: number, row: number): Vec3 {
  const u = (2 * column) / columns - 1;
  const v = row * Math.sqrt(Math.max(0, 1 - u * u));
  const crown = Math.max(0, 1 - u * u - v * v);
  // The centres of the pressed flutes stand proud, and fade out at the retaining lip.
  const flute = nth([0, 1.42, 0.96], column % 3) * (1 - 0.34 * Math.abs(row));
  const shoulder = Math.max(0, 1 - Math.abs(row + 0.035) / 0.115);
  const relief = Math.min(crown * 4, 1) * (flute + 1.2 * shoulder);
  return [
    origin[0] + GLASS_EDGE_MM + GLASS_CROWN_MM * crown + relief,
    origin[1] + v * GLASS_RADIUS,
    origin[2] + u * GLASS_RADIUS,
  ];
}

/** The flutes keep their width from top to bottom and meet the circular lip at zero relief. */
function pressedGlass(mesh: MeshBuilder, origin: Vec3, flutes: number): void {
  const columns = 3 * flutes;
  const sections = Array.from({ length: columns + 1 }, (_, i) =>
    PRISM_ROWS.map((row) => lensPoint(origin, i, columns, row)),
  );
  const rearCentre: Vec3 = [origin[0] + GLASS_EDGE_MM - 5, origin[1], origin[2]];
  for (let i = 0; i < columns; i += 1) {
    const left = nth(sections, i);
    const right = nth(sections, i + 1);
    for (let j = 0; j < PRISM_ROWS.length - 1; j += 1) {
      mesh.quad(nth(left, j), nth(left, j + 1), nth(right, j + 1), nth(right, j));
    }
    const top = PRISM_ROWS.length - 1;
    mesh.triangle(rearCentre, nth(left, 0), nth(right, 0));
    mesh.triangle(rearCentre, nth(right, top), nth(left, top));
  }
}

/** The headlamps for one of the two readings of their recess. */
export function headlampsOf(niche: NicheForm): PartBuilder {
  return (quality): BuiltPart => {
    const layout = new FrontLayout(quality);
    const meshes = new PartMeshes();
    const sides = layout.density.round;
    const seatX = headlamp.seatXMm;
    for (const side of [1, -1] as const) {
      const origin: Vec3 = [seatX, headlamp.centre[1], side * headlamp.centre[0]];
      const axis = { origin, along: [1, 0, 0], side: [0, 1, 0] } as const;
      if (niche === 'tray') {
        revolve(meshes.mesh('can', 'rubber'), CAN, axis, quality === 'mobile' ? 12 : sides);
      }
      if (quality === 'mobile') {
        addMobileHeadlamp(meshes, origin);
        continue;
      }
      revolve(meshes.mesh('rim', 'rubber'), BEZEL, axis, sides);
      revolve(meshes.mesh('retainer', 'aluminium'), RETAINER, axis, sides);
      revolve(meshes.mesh('body', 'steel'), REAR_SHELL, axis, sides);
      revolve(meshes.mesh('reflector', 'reflector'), REFLECTOR, axis, sides);
      pressedGlass(meshes.mesh('lens', 'lamp-glass'), origin, Math.max(6, Math.round(sides / 2)));
    }
    return { id: HEADLAMPS_ID, layer: 'equipment', fixed: meshes.build() };
  };
}

export const buildHeadlamps = headlampsOf('funnel');
