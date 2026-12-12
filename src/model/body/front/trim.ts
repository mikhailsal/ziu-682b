// The rolled rail and the enamel badge. Coordinates of the lettering are mm on the face
// of the badge, rightwards and upwards from the centre (2078334, 1897121 and 1408715).
import { frontEnd, param, shellForm } from '../../../data/index';
import type { Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';
import type { PartMeshes } from '../../core/partMeshes';
import { add, circle, framesAlong, revolve, slab, sweep, unit, type Frame } from '../../core/sweep';
import type { FrontLayout } from './layout';

const { beltMoulding: rail, emblem } = frontEnd;

function addRail(layout: FrontLayout, meshes: PartMeshes): void {
  const [low, high] = rail.y;
  const half = (high - low) / 2;
  const centre = low + half;
  const frame = (u: number): Frame => {
    const [x, , z] = layout.surface.normal(u, centre);
    return { origin: layout.surface.wall(u, centre), right: unit([x, 0, z]), up: [0, 1, 0] };
  };
  const e = rail.proudMm;
  const profile: Pt[] = [
    [-2, -half],
    [e - 6, -half],
    [e - 2, -half + 1],
    [e, -half + 4],
    [e, -7],
    [e - 4, -4],
    [e - 4, 4],
    [e, 7],
    [e, half - 4],
    [e - 2, half - 1],
    [e - 6, half],
    [-2, half],
  ];
  const coarse = layout.quality === 'mobile';
  const end = layout.surface.runAtX(rail.endXMm, centre);
  const runs = [-end, ...layout.runs().filter((u) => Math.abs(u) < end), end];
  const path = coarse
    ? runs.filter((u, i) => i % 2 === 0 || Math.abs(u) >= shellForm.frontCap.returnFromMm)
    : runs;
  const strip: Pt[] = [
    [-2, -half],
    [e, -half],
    [e, half],
    [-2, half],
  ];
  sweep(meshes.mesh('moulding', 'paint'), coarse ? strip : profile, path.map(frame));
  if (coarse) return;
  const hardware = meshes.mesh('rail-fixings', 'steel');
  const recess: Pt[] = [
    [9, -3],
    [11.8, -3],
    [11.8, 3],
    [9, 3],
  ];
  sweep(hardware, recess, runs.map(frame));
  // Small end pieces close the two beads at the post (882936).
  for (const side of [-1, 1]) {
    const cap: Pt[] = [
      [-1, -half],
      [e - 3, -half],
      [e + 1, -half + 4],
      [e + 1, half - 4],
      [e - 3, half],
      [-1, half],
    ];
    sweep(hardware, cap, [frame(side * (end - 5)), frame(side * (end + 1))]);
  }
  for (let n = -7; n <= 7; n += 1) {
    const { origin, right, up } = frame(162 * n);
    revolve(
      hardware,
      [
        [10, 0],
        [10, 4],
        [13, 4],
        [14.5, 3],
        [15, 0],
      ],
      { origin, along: right, side: up },
      12,
    );
  }
}

const strokes: readonly Pt[][] = [
  [
    [-43, 25],
    [-14, 25],
    [-16, 12],
    [-21, 6],
    [-17, 1],
    [-19, -23],
    [-24, -31],
    [-38, -36],
    [-40, -30],
    [-28, -25],
    [-25, -20],
    [-24, -1],
    [-29, 5],
    [-22, 15],
    [-22, 19],
    [-43, 19],
  ],
  [
    [-12, 1],
    [-5, 1],
    [-9, -29],
    [3, -21],
    [6, 1],
    [13, 1],
    [9, -25],
    [0, -28],
    [0, -27],
    [-17, -37],
  ],
  [
    [18, 29],
    [25, 29],
    [23, 9],
    [37, 9],
    [40, 29],
    [47, 29],
    [42, 1],
    [37, -5],
    [17, -15],
    [18, -8],
    [34, 2],
    [15, 2],
  ],
];

/** A turned rim, enamel field, raised sloping wing with an inset, and the three letter shapes. */
function addBadge(layout: FrontLayout, meshes: PartMeshes): void {
  const centre = layout.surface.wall(0, emblem.centreY);
  const metal = meshes.mesh('emblem', 'chrome');
  const field = meshes.mesh('badge-field', 'plastic');
  const red = meshes.mesh('badge-type', 'paint-dark');
  const r = emblem.discMm / 2;
  const end = emblem.thickMm;
  const at =
    (d: number) =>
    ([u, v]: Pt): Vec3 =>
      add(centre, [d, v, -u]);
  const axis = { origin: centre, along: [1, 0, 0], side: [0, 1, 0] } as const;
  if (layout.quality !== 'mobile')
    revolve(
      metal,
      [
        [-1, 0],
        [-1, r - 2],
        [1, r],
        [end, r],
        [end + 2, r - 2],
        [end + 2, r - 6],
        [end, r - 8],
        [end, 0],
      ],
      axis,
      layout.density.round,
    );
  slab(field, circle(r - 6, layout.density.round), [], at(end + 1), at(-1));
  for (const glyph of strokes) slab(red, glyph, [], at(end + 5), at(end + 0.6));
  const [z0, y0, z1, y1] = emblem.bar;
  const wing = (t: number, dy: number): Pt => [
    -z0 + (z0 - z1) * t,
    y0 - emblem.centreY + (y1 - y0) * t + dy,
  ];
  const w = emblem.barWidthMm / 2;
  slab(
    metal,
    [wing(0, 0), wing(0.09, -w), wing(0.89, -w), wing(1, 0), wing(0.95, w), wing(0.08, w)],
    [],
    at(end + 3),
    at(-1),
  );
  slab(
    red,
    [wing(0.04, 0), wing(0.12, -5), wing(0.87, -5), wing(0.96, 0), wing(0.93, 5), wing(0.11, 5)],
    [],
    at(end + 4),
    at(end + 2),
  );
}

/** The short grip on the centre pillar. Both feet terminate on the inclined metal strip. */
function addGrip(layout: FrontLayout, meshes: PartMeshes): void {
  const { baseY, heightMm, projectionMm, tubeMm } = frontEnd.grip;
  const grip = meshes.mesh('centre-handle', 'aluminium');
  const feet = meshes.mesh('handle-feet', 'rubber');
  const onPillar = (h: number): Vec3 => layout.surface.wall(0, h);
  const path: Vec3[] = [];
  for (const side of [1, -1]) {
    const y = side === 1 ? baseY : baseY + heightMm;
    const origin = onPillar(y);
    if (layout.quality !== 'mobile')
      revolve(
        feet,
        [
          [-2, 0],
          [-2, 16],
          [4, 16],
          [8, 13],
          [8, 0],
        ],
        { origin, along: [1, 0, 0], side: [0, 1, 0] },
        16,
      );
    const turn: Vec3[] = [origin];
    const steps = layout.quality === 'mobile' ? 1 : 5;
    for (let k = 0; k <= steps; k += 1) {
      const a = (k * Math.PI) / (2 * steps);
      turn.push(
        add(onPillar(y + side * 20 * (1 - Math.cos(a))), [
          projectionMm - 20 + 20 * Math.sin(a),
          0,
          0,
        ]),
      );
    }
    path.push(...(side === 1 ? turn : turn.reverse()));
  }
  sweep(grip, circle(tubeMm / 2, layout.density.corner * 2), framesAlong(path, [0, 0, 1]));
}

/** Each short strip ends on the side, just behind the vertical joint at the nose. */
function addSkirtRail(layout: FrontLayout, meshes: PartMeshes): void {
  const { heightMm, proudMm, endGapMm } = frontEnd.skirtMoulding;
  const { halfWidthMm, skirtShoulderMm: y } = shellForm.wall;
  const half = heightMm / 2;
  const first = param('door.front-end-x').value + endGapMm;
  const last = layout.surface.wall(layout.surface.halfSpan, y)[0] - endGapMm;
  const profile: Pt[] = [
    [-4, -half],
    [proudMm - 5, -half],
    [proudMm, 4 - half],
    [proudMm, half - 4],
    [proudMm - 5, half],
    [-4, half],
  ];
  for (const side of [-1, 1]) {
    const frame = (x: number): Frame => ({
      origin: [x, y, side * halfWidthMm],
      right: [0, 0, side],
      up: [0, 1, 0],
    });
    sweep(meshes.mesh('skirt-rail', 'steel'), profile, [frame(first), frame(last)]);
    if (layout.quality === 'mobile') continue;
    sweep(
      meshes.mesh('skirt-insert', 'rubber'),
      [
        [proudMm - 1, -10],
        [proudMm + 1, -8],
        [proudMm + 1, 8],
        [proudMm - 1, 10],
      ],
      [frame(first + 5), frame(last - 5)],
    );
  }
}

export function addTrim(layout: FrontLayout, meshes: PartMeshes): void {
  addRail(layout, meshes);
  addSkirtRail(layout, meshes);
  addBadge(layout, meshes);
  addGrip(layout, meshes);
}
