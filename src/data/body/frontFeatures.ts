// The details of the front end read from drawing [Ч] (task К.3, part two): the first digitization,
// in millimetres of the project frame. The front view gives [Z, Y], the side view [X, Y]. Where a
// detail is there twice, the one of the door side is kept (the left of the front view); the other
// is its mirror image within a third of a pixel. The second, independent digitization lives in
// research/tools/front-second-digitization.json and is held against this one by its test.
import type { DrawingViewId } from './drawingViews';
import type { FormPoint } from './formCurves';

export type FrontOutlineId =
  | 'windscreen-seal'
  | 'windscreen-glass'
  | 'route-housing'
  | 'route-frame'
  | 'route-window'
  | 'headlamp-recess'
  | 'headlamp-floor'
  | 'bumper-face'
  | 'side-bumper'
  | 'side-route-box'
  | 'side-windscreen';

export interface FrontOutline {
  readonly id: FrontOutlineId;
  readonly view: DrawingViewId;
  readonly title: string;
  /** The catalogue part whose outline in this view the drawn line is. */
  readonly part: string;
  /** Drawn once for the door side; the model has its mirror image as well. */
  readonly paired: boolean;
  readonly points: readonly FormPoint[];
  readonly note?: string;
}

/** Outlines as flat lists: first axis, second axis, first axis, ... */
const FLAT: Readonly<Record<FrontOutlineId, readonly number[]>> = {
  'windscreen-seal': [
    1189, 2363, 1185, 2388, 1175, 2411, 1161, 2433, 1142, 2451, 1118, 2465, 1091, 2473, 998, 2475,
    865, 2475, 733, 2475, 600, 2475, 468, 2475, 335, 2475, 202, 2475, 136, 2476, 110, 2471, 86,
    2462, 64, 2448, 45, 2428, 31, 2405, 22, 2377, 20, 2259, 20, 2180, 20, 2102, 20, 2024, 19, 1945,
    19, 1867, 20, 1788, 20, 1710, 21, 1586, 27, 1560, 37, 1536, 52, 1516, 72, 1499, 95, 1486, 123,
    1478, 202, 1478, 335, 1478, 468, 1478, 600, 1478, 733, 1478, 865, 1478, 998, 1478, 1104, 1478,
    1135, 1478, 1159, 1491, 1183, 1508, 1203, 1529, 1216, 1556, 1222, 1586, 1217, 1710, 1214, 1788,
    1210, 1867, 1208, 1945, 1204, 2024, 1201, 2102, 1197, 2180, 1194, 2259,
  ],
  'windscreen-glass': [
    1170, 2363, 1166, 2383, 1157, 2401, 1146, 2418, 1131, 2432, 1113, 2445, 1091, 2453, 998, 2455,
    865, 2455, 733, 2455, 600, 2455, 468, 2455, 335, 2455, 202, 2455, 136, 2456, 115, 2452, 97,
    2444, 79, 2433, 64, 2418, 51, 2399, 42, 2377, 39, 2259, 39, 2180, 39, 2102, 39, 2024, 39, 1945,
    39, 1867, 39, 1788, 39, 1710, 40, 1586, 46, 1565, 55, 1547, 68, 1531, 83, 1518, 101, 1506, 123,
    1499, 202, 1497, 335, 1497, 468, 1493, 600, 1497, 733, 1497, 865, 1497, 998, 1497, 1104, 1497,
    1127, 1501, 1149, 1510, 1168, 1522, 1184, 1540, 1196, 1561, 1203, 1586, 1200, 1710, 1197, 1788,
    1193, 1867, 1190, 1945, 1186, 2024, 1184, 2102, 1180, 2180, 1177, 2259,
  ],
  'route-housing': [
    636, 2736, 633, 2757, 625, 2777, 612, 2793, 595, 2806, 576, 2814, 554, 2816, 434, 2816, 235,
    2816, 3, 2816, -229, 2816, -428, 2816, -552, 2816, -574, 2813, -593, 2805, -609, 2792, -623,
    2776, -631, 2757, -633, 2736, -633, 2690, -633, 2651, -633, 2612, -633, 2573, -633, 2558, -633,
    2543, -627, 2529, -619, 2515, -605, 2506, -591, 2501, -575, 2501, -560, 2501, -428, 2501, -229,
    2501, 3, 2501, 235, 2501, 434, 2501, 560, 2501, 575, 2501, 591, 2501, 605, 2506, 619, 2515, 627,
    2529, 633, 2543, 633, 2558, 633, 2573, 633, 2612, 633, 2651, 633, 2690,
  ],
  'route-frame': [
    618, 2736, 617, 2747, 617, 2760, 614, 2771, 608, 2783, 598, 2792, 586, 2796, 572, 2797, 560,
    2797, 434, 2798, 235, 2798, 3, 2798, -229, 2798, -428, 2798, -560, 2797, -572, 2797, -586, 2796,
    -599, 2793, -609, 2784, -615, 2772, -619, 2760, -619, 2748, -619, 2736, -617, 2690, -617, 2651,
    -617, 2612, -619, 2573, -619, 2561, -619, 2549, -613, 2538, -606, 2528, -595, 2520, -584, 2518,
    -572, 2518, -560, 2518, -428, 2518, -229, 2518, 3, 2518, 235, 2518, 434, 2518, 560, 2518, 572,
    2518, 583, 2518, 595, 2521, 606, 2528, 613, 2538, 616, 2550, 617, 2562, 618, 2573, 617, 2612,
    617, 2651, 617, 2690,
  ],
  'route-window': [
    599, 2736, 599, 2744, 599, 2752, 599, 2762, 595, 2770, 588, 2776, 578, 2778, 569, 2779, 560,
    2778, 434, 2779, 235, 2779, 3, 2779, -229, 2779, -428, 2779, -560, 2779, -569, 2779, -578, 2778,
    -588, 2776, -595, 2771, -599, 2762, -600, 2752, -601, 2744, -600, 2736, -600, 2690, -600, 2651,
    -600, 2612, -600, 2573, -601, 2565, -600, 2556, -599, 2548, -593, 2541, -584, 2537, -576, 2537,
    -568, 2537, -560, 2537, -428, 2537, -229, 2537, 3, 2537, 235, 2537, 434, 2537, 560, 2537, 568,
    2537, 576, 2537, 584, 2538, 592, 2541, 598, 2548, 599, 2557, 599, 2565, 599, 2573, 600, 2612,
    600, 2651, 600, 2690,
  ],
  'headlamp-recess': [
    609, 957, 610, 936, 612, 914, 614, 890, 619, 867, 629, 844, 648, 829, 674, 824, 700, 823, 722,
    823, 742, 823, 761, 823, 779, 823, 797, 823, 816, 823, 836, 823, 857, 823, 883, 824, 909, 829,
    929, 844, 938, 867, 944, 890, 946, 914, 947, 936, 948, 957, 948, 980, 946, 1002, 944, 1025, 939,
    1049, 929, 1071, 910, 1087, 883, 1092, 857, 1093, 836, 1093, 816, 1092, 797, 1093, 779, 1093,
    761, 1093, 742, 1092, 722, 1093, 700, 1093, 674, 1092, 648, 1087, 629, 1072, 619, 1049, 614,
    1025, 611, 1002, 610, 980,
  ],
  'headlamp-floor': [
    905, 1011, 902, 1028, 894, 1044, 881, 1056, 865, 1064, 848, 1066, 710, 1066, 692, 1064, 676,
    1056, 664, 1044, 656, 1028, 653, 1011, 653, 904, 656, 887, 664, 872, 676, 859, 692, 851, 710,
    849, 848, 849, 865, 851, 881, 859, 894, 872, 902, 887, 905, 904,
  ],
  'bumper-face': [
    -1222, 647, -1225, 636, -1225, 533, -1225, 468, -1225, 415, -1221, 391, -1209, 376, -1197, 374,
    -693, 374, 0, 374, 700, 374, 1202, 374, 1215, 376, 1224, 391, 1228, 415, 1229, 468, 1229, 533,
    1229, 636, 1226, 647,
  ],
  'side-bumper': [
    8100, 655, 8204, 655, 8290, 655, 8310, 655, 8339, 654, 8353, 643, 8356, 638, 8355, 611, 8360,
    585, 8366, 559, 8371, 533, 8372, 507, 8367, 481, 8361, 455, 8359, 428, 8353, 402, 8340, 379,
    8324, 373, 8271, 373, 8204, 372, 8138, 372, 8102, 372, 8096, 402, 8096, 468, 8096, 533, 8096,
    598, 8097, 638,
  ],
  'side-route-box': [
    8254, 2856, 8282, 2856, 8308, 2856, 8309, 2821, 8314, 2756, 8314, 2690, 8314, 2625, 8314, 2560,
    8312, 2514, 8285, 2503, 8261, 2514, 8261, 2527, 8260, 2560, 8259, 2625, 8255, 2690, 8255, 2756,
    8251, 2821,
  ],
  'side-windscreen': [
    8079, 2411, 8084, 2425, 8090, 2439, 8098, 2451, 8108, 2462, 8121, 2470, 8136, 2474, 8151, 2475,
    8165, 2475, 8204, 2475, 8244, 2475, 8275, 2475, 8279, 2429, 8284, 2233, 8287, 2102, 8290, 1971,
    8292, 1775, 8300, 1644, 8302, 1514, 8296, 1475, 8244, 1475, 8204, 1475, 8184, 1471, 8165, 1471,
    8145, 1474, 8133, 1490, 8121, 1504, 8113, 1519, 8108, 1536, 8105, 1550, 8104, 1565, 8096, 1710,
    8093, 1814, 8089, 1919, 8086, 2024, 8082, 2128, 8080, 2233, 8076, 2337,
  ],
};

function pairs(flat: readonly number[]): FormPoint[] {
  const points: FormPoint[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) points.push([flat[i] ?? 0, flat[i + 1] ?? 0]);
  return points;
}

const outline = (
  id: FrontOutlineId,
  view: DrawingViewId,
  part: string,
  title: string,
  extra: { paired?: boolean; note?: string } = {},
): FrontOutline => ({
  id,
  view,
  part,
  title,
  paired: extra.paired ?? false,
  points: pairs(FLAT[id]),
  ...(extra.note === undefined ? {} : { note: extra.note }),
});

const pair = { paired: true } as const;

export const frontOutlines: readonly FrontOutline[] = [
  outline('windscreen-seal', 'front', 'body.windscreen', 'Наружная линия уплотнителя стекла', pair),
  outline('windscreen-glass', 'front', 'body.windscreen', 'Кромка стекла в уплотнителе', pair),
  outline('route-housing', 'front', 'body.route-indicators', 'Короб указателя маршрута', {
    note:
      'Верхняя линия короба между углами не нарисована: она уходит под линию крыши. Здесь она ' +
      'поставлена по шагу трёх линий короба; модель ведёт верх короба по своду крыши.',
  }),
  outline('route-frame', 'front', 'body.route-indicators', 'Рамка окна указателя'),
  outline('route-window', 'front', 'body.route-indicators', 'Окно указателя'),
  outline('headlamp-recess', 'front', 'body.front-mask', 'Выштамповка под фару', pair),
  outline('headlamp-floor', 'front', 'body.front-mask', 'Внутренний контур выштамповки', {
    paired: true,
    note: 'Тонкая серая линия касается ободка. На фото стенка изогнута. Для сверки взято сечение на одной пятой местной глубины от ободка.',
  }),
  outline('bumper-face', 'front', 'body.bumper-front', 'Лицо переднего бампера'),
  outline('side-bumper', 'side-right', 'body.bumper-front', 'Передний бампер сбоку'),
  outline('side-route-box', 'side-right', 'body.route-indicators', 'Короб указателя сбоку'),
  outline('side-windscreen', 'side-right', 'body.windscreen', 'Ветровое стекло сбоку', {
    note:
      'Передняя кромка слита с линией лобовой стенки. Задняя кромка нарисована в 200–230 мм от ' +
      'торца, что отвечает стёклам под 9,5° в плане. Для полной хорды до стойки принято около 7°, поэтому с ' +
      'моделью сверяется только передняя кромка: открытый вопрос front-windscreen-vee.',
  }),
];

export function frontOutline(id: FrontOutlineId): FrontOutline {
  const found = frontOutlines.find((item) => item.id === id);
  if (found === undefined) throw new Error(`no outline ${id} of the front end`);
  return found;
}

/** Single numbers of the first digitization, millimetres; the front view unless said otherwise. */
export const frontMarks = {
  /** The two seal lines beside the middle pillar: the pillar is the gap between them. */
  pillarZ: [20, -17],
  /** The belt moulding: its ends stand outside the body sides, its front 14 mm off the wall. */
  beltMoulding: { z: [1270, -1270], y: [1418, 1465], sideViewFrontX: 8321 },
  emblem: { centre: [0, 1255], ringDiameter: 153, bar: [133, 1178, -153, 1261], barWidth: 20 },
  headlamp: { centre: [778.5, 958], bezelDiameter: 215, lensDiameter: 172 },
  /** Lines of the bumper across the view: the lip, the top of the face, the crease, the bottom. */
  bumperLinesY: [672, 655, 517, 374],
  bumperLipZ: [1241, -1241],
  /** A step plate on the bumper: across and in height, and along the body in the side view. */
  bumperStep: { z: [555, 408], y: [637, 673], sideViewX: [8290, 8394] },
  /** The handle on the middle pillar: heights, and how far it stands off the wall in the side view. */
  pillarHandle: { y: [1799, 2010], sideViewX: [8292, 8343] },
} as const;
