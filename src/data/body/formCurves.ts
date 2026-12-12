// The curves of the body shell read from drawing [Ч] (plan, section 7.1): the first digitization.
// Each curve is an observation in one view, stored as points in millimetres of the project frame.
// The form tests compare the model with these points; whether the points themselves are right is
// checked by the second, independent digitization of the self-check (docs/acceptance.md).
import type { Fidelity } from '../core/quantity';
import type { SourceRef } from '../core/sources';
import type { DrawingViewId } from './drawingViews';

/** A point of a view: [horizontal axis, vertical axis] of that view, millimetres. */
export type FormPoint = readonly [number, number];

/** Two pixels of the drawing; one pixel is 6,6 mm along the body and 6,5 mm in height. */
export const DIGITIZING_TOLERANCE_MM = 15;

export type FormCurveId =
  | 'cross-contour'
  | 'cross-contour-rear'
  | 'roof-line'
  | 'rear-profile'
  | 'front-profile'
  | 'skirt-line'
  | 'plan-contour';

export interface FormCurve {
  readonly id: FormCurveId;
  readonly view: DrawingViewId;
  readonly title: string;
  readonly points: readonly FormPoint[];
  readonly toleranceMm: number;
  readonly fidelity: Fidelity;
  readonly src: SourceRef;
  /** For a plan curve: the height of the horizontal section and the traced line of the wall. */
  readonly section?: {
    readonly heightMm: number;
    readonly wallLine: 'outer' | 'inner';
    readonly note: string;
  };
  /** The curve covers a part of the outline only; the rest is hidden behind other lines. */
  readonly partial?: boolean;
  /** Named points of the curve by their index: where the roof ends at the gutter, where the belt is. */
  readonly marks?: { readonly gutter: number; readonly belt: number };
  readonly note?: string;
}

const SRC: SourceRef = { source: 'drawing', note: 'ZIU9_A_10.jpg' };
const base = { toleranceMm: DIGITIZING_TOLERANCE_MM, fidelity: 'drawing', src: SRC } as const;

export const formCurves: readonly FormCurve[] = [
  {
    ...base,
    id: 'cross-contour',
    view: 'front',
    title: 'Поперечный контур: свод крыши, жёлоб, боковина',
    // Half of the contour from the roof ridge down to the skirt, the mean of both sides of the view.
    points: [
      [0, 2857],
      [232, 2852],
      [398, 2844],
      [497, 2837],
      [557, 2834],
      [637, 2828],
      [716, 2819],
      [796, 2810],
      [875, 2798],
      [955, 2785],
      [995, 2775],
      [1034, 2764],
      [1074, 2751],
      [1114, 2736],
      [1154, 2715],
      [1194, 2684],
      [1200, 2677],
      [1205, 2625],
      [1209, 2560],
      [1212, 2429],
      [1219, 2298],
      [1223, 2167],
      [1228, 2037],
      [1235, 1906],
      [1238, 1775],
      [1243, 1644],
      [1250, 1514],
      [1250, 1121],
      [1250, 729],
      [1250, 350],
    ],
    marks: { gutter: 16, belt: 26 },
    note:
      'Свод под кожухом на крыше закрыт: три точки у оси сняты по дуге, видной под кожухом. ' +
      'Лист арки колеса и поясной молдинг выступают за борт на 20 мм и в контур не входят.',
  },
  {
    ...base,
    id: 'cross-contour-rear',
    view: 'rear',
    title: 'Поперечный контур на виде сзади',
    partial: true,
    points: [
      [1073, 2751],
      [1113, 2734],
      [1152, 2713],
      [1192, 2684],
      [1204, 2628],
      [1207, 2563],
      [1214, 2367],
      [1223, 2105],
      [1233, 1844],
      [1243, 1582],
      [1250, 1452],
      [1250, 1190],
    ],
    note: 'Середина свода закрыта постаментом, низ борта закрыт скруглением задних углов.',
  },
  {
    ...base,
    id: 'roof-line',
    view: 'side-right',
    title: 'Линия крыши',
    points: [
      [-3362, 2857],
      [-609, 2857],
      [2042, 2857],
      [4692, 2857],
      [7343, 2857],
      [8251, 2857],
    ],
    note: 'Прямая горизонтальная линия на всей длине; постамент и кожух в контур не входят.',
  },
  {
    ...base,
    id: 'rear-profile',
    view: 'side-right',
    title: 'Профиль задней части',
    points: [
      [-3362, 2857],
      [-3362, 2756],
      [-3366, 2645],
      [-3372, 2560],
      [-3379, 2429],
      [-3382, 2233],
      [-3389, 2037],
      [-3392, 1840],
      [-3399, 1644],
      [-3402, 1481],
      [-3402, 1121],
      [-3402, 696],
      [-3402, 469],
    ],
    note: 'Без козырька с фонарём над окном, без бампера и лестницы.',
  },
  {
    ...base,
    id: 'front-profile',
    view: 'side-right',
    title: 'Профиль лобовой части',
    points: [
      [8251, 2857],
      [8254, 2756],
      [8257, 2658],
      [8261, 2560],
      [8277, 2481],
      [8279, 2429],
      [8284, 2233],
      [8290, 2037],
      [8294, 1775],
      [8301, 1579],
      [8304, 1494],
      [8307, 1383],
      [8307, 1121],
      [8307, 696],
      [8307, 370],
    ],
    note: 'Без коробки маршрутного указателя (выступает на 60 мм вперёд) и без бампера.',
  },
  {
    ...base,
    id: 'skirt-line',
    view: 'side-right',
    title: 'Нижняя кромка юбки',
    points: [
      // The rear rise was re-read after the second digitization: the first reading stood 12 mm high.
      [-3402, 469],
      [-3212, 469],
      [-3180, 462],
      [-3041, 432],
      [-2869, 394],
      [-2696, 357],
      [-2665, 350],
      [-1272, 350],
      [1379, 350],
      [4030, 350],
      [6680, 350],
      [7648, 350],
      [7807, 357],
      [8005, 366],
      [8307, 370],
    ],
    note:
      'Кромка бортовых панелей; арки колёс в неё не входят. Под дверями кромка ниже: порог створок ' +
      'на 19 мм, ступенька на 48 мм; оболочка идёт там по 350 мм.',
  },
  {
    ...base,
    id: 'plan-contour',
    view: 'plan',
    title: 'Контур в плане',
    section: {
      // read at the bumper: higher up the corner of the front draws in (shellForm.frontCap)
      heightMm: 600,
      wallLine: 'outer',
      note: 'допущение — разрез за передним бампером, ниже открытой части маски',
    },
    // Half of the contour on the door side, from the rear centre to the front centre; the mean of
    // both sides of the view.
    points: [
      [-3402, 0],
      [-3402, 399],
      [-3402, 746],
      [-3397, 779],
      [-3392, 819],
      [-3385, 859],
      [-3375, 899],
      [-3366, 939],
      [-3352, 979],
      [-3337, 1019],
      [-3322, 1059],
      [-3304, 1099],
      [-3284, 1138],
      [-3261, 1178],
      [-3238, 1218],
      [-3225, 1238],
      [-3216, 1250],
      [-1931, 1250],
      [720, 1250],
      [3370, 1250],
      [6021, 1250],
      [8118, 1250],
      [8126, 1238],
      [8152, 1198],
      [8176, 1158],
      [8198, 1119],
      [8216, 1079],
      [8234, 1039],
      [8247, 999],
      [8261, 959],
      [8274, 919],
      [8284, 879],
      [8294, 839],
      [8298, 799],
      [8304, 759],
      [8307, 719],
      [8307, 399],
      [8307, 0],
    ],
    note: 'Дуга угла подходит к линии борта под углом около 55°: на чертеже там излом.',
  },
];

export function formCurve(id: FormCurveId): FormCurve {
  const found = formCurves.find((curve) => curve.id === id);
  if (found === undefined) throw new Error(`unknown form curve ${id}`);
  return found;
}

/** The outline of the body in one view: a closed chain of curves, mirrored where the view is symmetric. */
export interface ViewOutline {
  readonly view: DrawingViewId;
  readonly chain: readonly { readonly curve: FormCurveId; readonly reversed: boolean }[];
  /** The chain is a half: the other half is its mirror image about the plane of symmetry. */
  readonly mirror: boolean;
}

/**
 * The drawing continues the belt width straight to the bottom. On 1503104, between
 * rows 630 and 725 the outer edge turns in by about 11 pixels after allowing for
 * roll (about 0.25 px/mm). Use this independent estimate on both digitizations.
 * Only the transverse coordinate below the lower moulding changes. Published
 * drawing coordinates and the unadjusted comparison sheets stay intact.
 */
export function withPhotoSkirt(view: DrawingViewId, point: FormPoint): FormPoint {
  const [u, v] = point;
  const height = view === 'plan' ? formCurve('plan-contour').section?.heightMm : v;
  if (height === undefined || height >= 750 || view === 'side-right') return point;
  const inset = (45 * (750 - height)) / (750 - 350);
  if (view === 'plan') return [u, v * (1 - inset / 1250)];
  return [u - Math.sign(u) * inset, v];
}

export const viewOutlines: readonly ViewOutline[] = [
  {
    view: 'side-right',
    chain: [
      { curve: 'roof-line', reversed: false },
      { curve: 'front-profile', reversed: false },
      { curve: 'skirt-line', reversed: true },
      { curve: 'rear-profile', reversed: true },
    ],
    mirror: false,
  },
  { view: 'front', chain: [{ curve: 'cross-contour', reversed: false }], mirror: true },
  { view: 'rear', chain: [{ curve: 'cross-contour-rear', reversed: false }], mirror: true },
  { view: 'plan', chain: [{ curve: 'plan-contour', reversed: false }], mirror: true },
];
