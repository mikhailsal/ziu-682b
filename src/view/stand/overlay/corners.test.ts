// The distant corner is a silhouette, not the projection of a fixed point on the
// vehicle. Measure its intersection with the same image rows on both sides of the bus.
import { expect, it } from 'vitest';
import { extent, partBuilders, partTriangles, type Tri, type Vec3 } from '../../../model/index';
import { plateCamera, project } from './camera';
import { PLATES, type Plate } from './plates';

type Reading = readonly [row: number, x: number];
type Sample = readonly [
  id: string,
  side: 1 | -1,
  panel: readonly Reading[],
  bumper: readonly Reading[],
];

// Trace of the edge in the original JPEG, at pixel centres. On 1503104 the bumper is off.
// The two photographs of № 425 show opposite sides. The other scans include shallow
// views where registration shifts the whole corner by several pixels.
const samples: readonly Sample[] = [
  [
    '568177',
    1,
    [
      [491, 998.5],
      [502, 999.5],
      [512, 998.5],
      [531, 997.5],
    ],
    [
      [546, 999.5],
      [552, 999.5],
      [555, 998.5],
    ],
  ],
  [
    '2078334',
    1,
    [
      [687, 1100.5],
      [730, 1102.5],
      [790, 1105.5],
      [852, 1107.5],
    ],
    [
      [902, 1120.5],
      [918, 1122.5],
      [933, 1120.5],
    ],
  ],
  [
    '2078335',
    -1,
    [
      [750, 334.5],
      [780, 334.5],
      [820, 335.5],
      [850, 336.5],
    ],
    [
      [882, 331.5],
      [890, 330.5],
      [902, 329.5],
    ],
  ],
  [
    '640494',
    1,
    [
      [481, 815.5],
      [514, 815.5],
      [538, 815.5],
      [570, 815.5],
    ],
    [
      [610, 821.5],
      [618, 822.5],
      [630, 822.5],
    ],
  ],
  [
    '1408715',
    1,
    [
      [490, 1114.5],
      [513, 1115.5],
      [540, 1115.5],
      [567, 1116.5],
    ],
    [
      [588, 1122.5],
      [597, 1123.5],
      [610, 1123.5],
    ],
  ],
  [
    '651969',
    1,
    [
      [495, 909.5],
      [526, 909.5],
      [552, 909.5],
      [572, 908.5],
    ],
    [
      [608, 912.5],
      [619, 913.5],
      [628, 913.5],
    ],
  ],
  [
    '631786',
    -1,
    [
      [523, 140.5],
      [550, 140.5],
      [578, 138.5],
      [605, 138.5],
    ],
    [
      [636, 130.5],
      [644, 128.5],
      [656, 129.5],
    ],
  ],
  [
    '1236372',
    -1,
    [
      [620, 297.5],
      [652, 297.5],
      [680, 296.5],
      [702, 298.5],
    ],
    [
      [726, 286.5],
      [735, 285.5],
      [744, 286.5],
    ],
  ],
  [
    '2002415',
    1,
    [
      [484, 1168.5],
      [507, 1168.5],
      [530, 1168.5],
      [550, 1168.5],
    ],
    [
      [573, 1174.5],
      [578, 1175.5],
      [587, 1174.5],
    ],
  ],
  [
    'tp1844997',
    1,
    [
      [530, 1088.5],
      [560, 1088.5],
      [595, 1087.5],
      [615, 1085.5],
    ],
    [
      [652, 1089.5],
      [660, 1090.5],
      [672, 1090.5],
    ],
  ],
  [
    'tp650917',
    1,
    [
      [484, 640.5],
      [511, 640.5],
      [538, 641.5],
      [562, 641.5],
    ],
    [
      [582, 642.5],
      [590, 643.5],
      [600, 643.5],
    ],
  ],
  [
    '1503104',
    1,
    [
      [480, 924.5],
      [519, 925.5],
      [557, 926.5],
      [602, 927.5],
    ],
    [],
  ],
];

function surface(id: string, name: string) {
  const build = partBuilders[id];
  if (!build) throw new Error(id);
  return partTriangles(build('high')).filter((t) => t.surface === name);
}

const skin = surface('body.front-mask', 'skin-lower');
const trough = surface('body.bumper-front', 'trough');

function projected(plate: Plate, faces: readonly Tri[]): Tri[] {
  // None of the selected frames needs lens correction: a straight edge stays straight.
  expect(plate.pose[9]).toBe(0);
  const camera = plateCamera(plate);
  const pixel = (p: Vec3): Vec3 => {
    const { x, y } = project(plate, camera, p, 0);
    return [x, y, 0];
  };
  return faces.map(({ surface, points: [a, b, c] }) => ({
    surface,
    points: [pixel(a), pixel(b), pixel(c)],
  }));
}

function trace(plate: Plate, side: number, faces: readonly Tri[], marks: readonly Reading[]) {
  const triangles = projected(plate, faces);
  return marks.map(([row, x]) => {
    const span = extent(triangles, 'y', 'x', row + 0.5);
    if (!span) throw new Error(plate.file + ' row ' + String(row));
    const at = span[side > 0 ? 1 : 0];
    return { row, at, error: at - x };
  });
}

it('keeps the far corner straight and both outlines close to the original scans', () => {
  const panelErrors: number[] = [];
  const bumperErrors: number[] = [];
  for (const [id, side, panel, bumper] of samples) {
    const plate = PLATES.find((p) => p.file === id + '.jpg');
    if (!plate) throw new Error(id);
    const edge = trace(plate, side, skin, panel);
    const lip = trace(plate, side, trough, bumper);
    panelErrors.push(...edge.map((point) => point.error));
    bumperErrors.push(...lip.map((point) => point.error));

    // This also checks shape on scans with a nearly constant registration offset.
    const first = edge[0],
      last = edge.at(-1);
    if (!first || !last) throw new Error(id);
    for (const { row, at } of edge) {
      const t = (row - first.row) / (last.row - first.row);
      const chord = first.at + (last.at - first.at) * t;
      expect(Math.abs(at - chord), id + ' panel bow').toBeLessThan(1);
    }
    for (const { row, error } of [...edge, ...lip]) {
      expect(Math.abs(error), id + ' row ' + String(row)).toBeLessThan(5.5);
    }
  }

  for (const group of [panelErrors, bumperErrors]) {
    const sum = group.reduce((n, v) => n + v * v, 0);
    expect(Math.sqrt(sum / group.length)).toBeLessThan(2.5);
  }
});
