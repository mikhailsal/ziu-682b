// The distant corner is a silhouette, not the projection of a fixed point on the
// vehicle. Measure its intersection with the same image rows on both sides of the bus.
import { expect, it } from 'vitest';
import {
  extent,
  partBuilders,
  partTriangles,
  section,
  type Tri,
  type Vec3,
} from '../../../model/index';
import { compare, plateCamera, project, rms } from './camera';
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

function surface(id: string, ...names: string[]) {
  const build = partBuilders[id];
  if (!build) throw new Error(id);
  return partTriangles(build('high')).filter((t) => !names.length || names.includes(t.surface));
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
    const plate = scan(id);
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

function scan(id: string) {
  const plate = PLATES.find((p) => p.file === id + '.jpg');
  if (!plate) throw new Error(id);
  return plate;
}

const seal = surface('body.windscreen', 'seal');
const trim = surface('body.front-mask', 'moulding');
const upper = surface('body.front-mask', 'skin-upper');

function span(faces: readonly Tri[], axis: 'x' | 'y', at: number) {
  const bounds = extent(faces, axis, axis === 'x' ? 'y' : 'x', at);
  if (!bounds) throw new Error('No intersection at ' + axis + '=' + String(at));
  return bounds;
}

// The shade boundary at the back of the straight jamb is softer than the
// rubber. Read its horizontal position separately from the four frame marks.
it('places the junction of the destination box and header on both oblique views', () => {
  const traces: readonly (readonly [string, 1 | -1, readonly Reading[]])[] = [
    [
      '511640',
      1,
      [
        [18.5, 868.7],
        [35.5, 869.6],
        [52.5, 870.6],
        [61.5, 868.8],
      ],
    ],
    [
      '1236372',
      -1,
      [
        [362.5, 507.5],
        [376.5, 506.7],
        [390.5, 506.4],
      ],
    ],
    [
      '631787',
      1,
      [
        [266.5, 762.5],
        [279.5, 763],
        [291.5, 763.5],
      ],
    ],
    [
      'tp164339',
      -1,
      [
        [147.5, 261],
        [167.5, 260],
        [176.5, 259],
      ],
    ],
    [
      '2078334',
      1,
      [
        [269.5, 677.7],
        [285.5, 678.5],
        [305.5, 679.5],
        [315.5, 679.5],
      ],
    ],
    [
      '640494',
      1,
      [
        [170.5, 486.5],
        [181.5, 487.5],
        [199.5, 487.5],
      ],
    ],
  ];
  const errors: number[] = [];
  for (const [id, side, readings] of traces) {
    // The end of the pressing lies under the skin. Its visible edge is
    // the intersection of the side plane with the outermost sheet.
    const cut = section(upper, 'z', side * 634)
      .filter(([a, b]) => Math.max(a[1], b[1]) >= 2538 && Math.min(a[1], b[1]) <= 2750)
      .map(([a, b]): Tri => ({ surface: 'skin-upper', points: [a, b, b] }));
    const seam = projected(scan(id), cut);
    for (const [row, x] of readings) {
      const error = span(seam, 'y', row)[1] - x;
      expect(Math.abs(error), id + ' row ' + String(row)).toBeLessThan(3);
      errors.push(error);
    }
  }
  expect(Math.hypot(...errors) / Math.sqrt(errors.length)).toBeLessThan(1.5);
});

it('leaves the thin strip of metal above the windscreen visible from above', () => {
  const box = surface('body.route-indicators', 'housing', 'frame');
  for (const id of ['837876', '441163']) {
    const plate = scan(id);
    const glass = projected(plate, seal);
    const sign = projected(plate, box);
    const xs = sign.flatMap((t) => t.points.map((p) => p[0]));
    const gaps: number[] = [];
    const end = Math.max(...xs);
    for (let x = Math.ceil(Math.min(...xs)); x < end; x += 0.5) {
      const rubber = extent(glass, 'x', 'y', x);
      if (rubber) gaps.push(rubber[0] - span(sign, 'x', x)[1]);
    }
    expect(gaps.length, id).toBeGreaterThan(100);
    expect(Math.min(...gaps), id).toBeGreaterThan(0.2);
  }
});

// Top, middle and bottom of the arc in the original scans. The middle
// stands outside the chord even where the upper corner is only 12 px high.
it('rounds the roof into the post above the marker', () => {
  for (const [id, rows, xs] of [
    ['1461072', [48, 55, 62], [696, 702, 705]],
    ['651969', [245, 251, 257], [887, 892, 894]],
  ] as const) {
    const wall = projected(scan(id), upper);
    const sag = (a: number, b: number, c: number) => b - (a + c) / 2;
    const [a, b, c] = rows;
    const at = (y: number) => span(wall, 'y', y)[1];
    const offset = sag(at(a), at(b), at(c)) - sag(xs[0], xs[1], xs[2]);
    expect(Math.abs(offset), id + ' roof').toBeLessThan(0.6);
    // Three points can miss a straight facet and a kink between them.
    // Follow the tangent down to the post in half-pixel steps on the scan.
    const slope = (y: number) => (Math.atan2(0.5, at(y + 0.5) - at(y)) * 180) / Math.PI;
    for (let y = a - 5; y <= c + 2; y += 0.5) {
      const turn = slope(y) - slope(y - 0.5);
      expect(turn, id + ' roof reversal').toBeGreaterThan(-0.25);
      expect(turn, id + ' roof kink').toBeLessThan(7.5);
    }
  }
});

// Trace every row from the foot of the roof radius to the side of the pane.
// Compare the lens with the edge on its own row so a shift in registration
// cannot stand in for the overhang. Only two scans have a clear enough tip here.
it('carries the far post straight past the projecting lens on oblique views', () => {
  const lens = surface('body.marker-lamps', 'marker-lens');
  for (const [id, side, top, bottom, overhang, uncut] of [
    ['1461072', 1, 68, 127, 4],
    ['651969', 1, 263, 315, 6.5],
    ['2078334', 1, 345, 427],
    ['2078335', -1, 485, 543],
    ['511640', 1, 133, 155],
    ['511640', 1, 133, 193, undefined, true],
  ] as const) {
    const plate = scan(id);
    // On № 504 the sight line enters the aperture just below the marker.
    // Check the metal above it, then the same section of the uncut body.
    const wall = projected(plate, uncut ? surface('body.shell', 'front') : upper);
    const at = (y: number) => span(wall, 'y', y)[side > 0 ? 1 : 0];
    const x0 = at(top),
      x1 = at(bottom);
    for (let y = top; y <= bottom; y++) {
      const chord = x0 + ((x1 - x0) * (y - top)) / (bottom - top);
      expect(Math.abs(at(y) - chord), id + ' post row ' + String(y)).toBeLessThan(0.45);
    }
    if (overhang === undefined) continue;
    const pixels = projected(plate, lens).flatMap((t) => t.points);
    const [x, y] = pixels.reduce((a, b) => (side * a[0] > side * b[0] ? a : b));
    expect(Math.abs(side * (x - at(y)) - overhang), id + ' lens').toBeLessThan(2);
  }
});

it('keeps the vertical seal behind the curve of the distant pane on both oblique views', () => {
  const pane = surface('body.windscreen', 'glass');
  for (const [id, side, top, bottom] of [
    ['511640', 1, 173, 345],
    ['882936', -1, 247, 431],
  ] as const) {
    const plate = scan(id);
    const outer = (faces: readonly Tri[]) => {
      const view = projected(
        plate,
        faces.filter((t) => t.points.every((p) => side * p[2] < 0)),
      );
      return (y: number) => side * span(view, 'y', y)[side === 1 ? 1 : 0];
    };
    const glass = outer(pane),
      rubber = outer(seal);
    for (let y = top; y <= bottom; y++) {
      expect(glass(y) - rubber(y), id + ' row ' + String(y)).toBeGreaterThan(0);
    }
  }
});

it('follows the upper bead on the far pane of № 504 without a reverse turn below the box', () => {
  const rubber = projected(scan('511640'), seal);
  const top = (x: number) => span(rubber, 'x', x)[0];
  // Outer edge read at pixel centres on the original scan, before magnification.
  for (const [x, y] of [
    [948.5, 125],
    [956.5, 128],
    [966.5, 133.5],
    [976.5, 138],
    [984.5, 143],
    [990.5, 147],
    [996.5, 151],
    [1000.5, 154],
    [1003.5, 158],
  ] as const) {
    expect(Math.abs(top(x) - y), String(x)).toBeLessThan(1.25);
  }
  const slope = (x: number) => (Math.atan2(top(x + 1) - top(x - 1), 2) * 180) / Math.PI;
  for (let x = 956; x <= 999; x++) {
    const turn = slope(x) - slope(x - 1);
    expect(turn).toBeGreaterThan(-0.15);
    expect(turn).toBeLessThan(2.5);
  }
});

it('checks the roof markers against all 46 visible centres without moving the cameras', () => {
  const centres = PLATES.flatMap((plate) =>
    compare(plate).filter((mark) => mark.key === 'ml' || mark.key === 'mr'),
  );
  expect(centres).toHaveLength(46);
  expect(centres.every((mark) => mark.check)).toBe(true);
  expect(rms(centres)).toBeLessThan(3);
});

// Approximate axes on the high view of № 257. Use the fasteners, since the
// apparent outline of each lens includes its depth and the rounded corners.
it('turns the marker lamps with the upper corners of the body', () => {
  const screws = surface('body.marker-lamps', 'marker-screws');
  const plate = scan('837876');
  function slope(side: number) {
    function centre(end: number) {
      const screw = screws.filter((t) =>
        t.points.every(([, , z]) => z * side > 0 && (Math.abs(z) - 1088) * end > 0),
      );
      const pixels = projected(plate, screw).flatMap((t) => t.points);
      expect(pixels.length).toBeGreaterThan(0);
      function mid(axis: 0 | 1) {
        const values = pixels.map((p) => p[axis]);
        return (Math.max(...values) + Math.min(...values)) / 2;
      }
      return { x: mid(0), y: mid(1) };
    }
    const a = centre(1),
      b = centre(-1);
    return (Math.atan((b.y - a.y) / (b.x - a.x)) * 180) / Math.PI;
  }
  expect(Math.abs(slope(1) + 4)).toBeLessThan(3);
  expect(Math.abs(slope(-1) + 21)).toBeLessThan(4);
});

// The registration marks are virtual intersections of straight lines.
// These readings follow the visible rubber itself, including the corner.
it('follows the seal under the marker on the overhead and street views', () => {
  for (const [id, tolerance, readings] of [
    [
      '441163',
      1.1,
      [
        [315.5, 442],
        [319.5, 443],
        [324.5, 443.5],
        [328.5, 444],
        [331.5, 445],
        [332.5, 446],
        [333.5, 447.5],
      ],
    ],
    [
      '2078335',
      3.5,
      [
        [705.5, 478],
        [732.5, 476.5],
        [741.5, 475.5],
        [750.5, 476],
        [760.5, 479],
        [766.5, 483.5],
        [770.5, 488],
      ],
    ],
    [
      '511640',
      3,
      [
        [780.5, 62],
        [785.5, 61],
        [790.5, 61],
        [799.5, 62.5],
        [806.5, 65],
      ],
    ],
  ] as const) {
    const rubber = projected(scan(id), seal);
    for (const [x, y] of readings) {
      expect(Math.abs(span(rubber, 'x', x)[0] - y), id + ' column ' + String(x)).toBeLessThan(
        tolerance,
      );
    }
  }
});

it('keeps both pillars narrow and the moulding clear of the lower seal', () => {
  for (const [id, edge, row, x, column] of [
    ['882936', 1, 310, 265, 217],
    ['511640', 0, 215, 752, 840],
  ] as const) {
    const plate = scan(id);
    const glass = projected(plate, seal);
    const rail = projected(plate, trim);
    const rubber = span(glass, 'y', row)[edge];
    const joint = span(projected(plate, upper), 'y', row)[edge];
    expect(Math.abs(rubber - x), id).toBeLessThan(4);
    expect(Math.abs(joint - rubber), id).toBeGreaterThan(8);
    expect(Math.abs(joint - rubber), id).toBeLessThan(18);
    const gap = span(rail, 'x', column)[0] - span(glass, 'x', column)[1];
    expect(gap, id).toBeGreaterThan(5);
    expect(gap, id).toBeLessThan(10);
    if (id === '882936') {
      const tip = Math.max(...rail.flatMap((t) => t.points.map((p) => p[0])));
      expect(Math.abs(tip - 270)).toBeLessThan(3);
    }
  }
});

it('registers the distant side of № 4107 as well as the landmarks on the front', () => {
  const plate = scan('tp650917');
  const shell = projected(plate, surface('body.shell'));
  for (const row of [360, 415, 475, 505]) {
    expect(Math.abs(span(shell, 'y', row)[0] - 212)).toBeLessThan(3);
  }
  const marks = compare(plate);
  expect(rms(marks.filter((m) => !m.check))).toBeLessThan(2.1);
  expect(rms(marks.filter((m) => m.check))).toBeLessThan(2.6);
});

// The door jamb and the far edge under the missing bumper are independent of the
// window and indicator landmarks used to solve this camera. Use the visible skin,
// excluding the projecting end of the lower rubbing strip and the exposed steel.
it('turns both sides of the skirt inward under the lower moulding on № 117', () => {
  const plate = scan('1503104');
  expect(plate.bumperRemoved).toBe(true);
  expect(plate.fittingsRemoved).toBe(true);
  const panel = projected(plate, skin);
  const edge = (row: number, side: 0 | 1) => span(panel, 'y', row + 0.5)[side];
  for (const [row, x] of [
    [585, 354.5],
    [642, 358.5],
    [680, 363.5],
    [712, 367.5],
  ] as const) {
    expect(Math.abs(edge(row, 0) - x)).toBeLessThan(4);
  }
  for (const [row, x] of [
    [598, 927.5],
    [614, 926.5],
    [637, 924.5],
    [663, 922.5],
    [680, 920.5],
  ] as const) {
    expect(Math.abs(edge(row, 1) - x)).toBeLessThan(4);
  }
  expect(edge(712, 0) - edge(642, 0)).toBeGreaterThan(7);
  expect(edge(598, 1) - edge(680, 1)).toBeGreaterThan(7);
});

// Lower edge of the painted sheet, clear of the frame and the two torn openings.
// No points on this edge were used to solve the pose of the stripped trolleybus.
it('follows the exposed bottom edge of the front panel on № 117', () => {
  // At the right of the image the skirt behind the end of the bumper
  // projects onto the same columns. Follow the sheet above the 655 mm shelf.
  const apron = skin.filter((t) => t.points.every(([, y]) => y > 655));
  const panel = projected(scan('1503104'), apron);
  for (const [x, y] of [
    [411, 658],
    [463, 656],
    [573, 647],
    [677, 642],
    [778, 636],
    [909, 623],
  ] as const) {
    expect(Math.abs(span(panel, 'x', x + 0.5)[1] - y), String(x)).toBeLessThan(4.5);
  }
});
