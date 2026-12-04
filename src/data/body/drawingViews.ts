// The four views of drawing [Ч] as measuring frames (plan, section 7.1). A curve of the body is an
// observation in one view, so every view records how its pixels turn into millimetres of the
// project frame: which printed dimension gives the scale and which lines give the reference axes.
// The image itself stays on the owner's machine; only the numbers read from it are published.
import type { SourceRef } from '../core/sources';

export const DRAWING_VIEW_IDS = ['side-right', 'front', 'rear', 'plan'] as const;
export type DrawingViewId = (typeof DRAWING_VIEW_IDS)[number];

/** An axis of the project frame: X forward, Y up, Z to the door side. */
export type FrameAxis = 'x' | 'y' | 'z';

/** One axis of a view: pixels tied to millimetres, linear between neighbouring anchors. */
export interface ViewAxis {
  readonly axis: FrameAxis;
  /** Pairs [pixel, millimetre] with ascending pixels. */
  readonly anchors: readonly (readonly [number, number])[];
  /** The printed dimensions and lines of the view that give the anchors. */
  readonly calibration: string;
}

export interface DrawingView {
  readonly id: DrawingViewId;
  readonly title: string;
  /** File name in the owner's local copy of the source. */
  readonly image: string;
  readonly src: SourceRef;
  /** The rectangle of the view in the image, pixels: left, top, right, bottom. */
  readonly crop: readonly [number, number, number, number];
  readonly horizontal: ViewAxis;
  readonly vertical: ViewAxis;
  readonly note?: string;
}

const IMAGE = 'ZIU9_A_10.jpg';
const SRC: SourceRef = { source: 'drawing', note: 'габаритный чертёж ЗиУ-9Б, файл ZIU9_A_10.jpg' };

/**
 * Heights. The drawing is not drawn to one vertical scale: the gap between the road and the skirt
 * is stretched. Three printed levels tie the axis: the road, the skirt at 350 mm and the roof at
 * 2857 mm. With them the printed 630 and 805 fall within 4 mm (see `drawingScaleChecks`).
 */
const HEIGHT_CALIBRATION =
  'уровень дороги (толстая линия), нижняя кромка юбки по размеру 350, линия крыши по размеру 2857';

const SIDE_HEIGHTS: ViewAxis = {
  axis: 'y',
  anchors: [
    [134.5, 2857],
    [518, 350],
    [575.5, 0],
  ],
  calibration: HEIGHT_CALIBRATION,
};

/** The rear view repeats the heights of the front view 790,5 px lower in the image. */
const REAR_HEIGHTS: ViewAxis = {
  axis: 'y',
  anchors: [
    [925, 2857],
    [1308.5, 350],
    [1366, 0],
  ],
  calibration: `${HEIGHT_CALIBRATION}; уровни перенесены с вида спереди по линии дороги`,
};

export const drawingViews: Readonly<Record<DrawingViewId, DrawingView>> = {
  'side-right': {
    id: 'side-right',
    title: 'Вид справа',
    image: IMAGE,
    src: SRC,
    crop: [90, 20, 2060, 640],
    horizontal: {
      axis: 'x',
      anchors: [
        [178.5, -3402],
        [1945.5, 8307],
      ],
      calibration:
        'выносные линии контура кузова: задний свес 3402, база 6025 и передний свес 2282, в сумме 11 709',
    },
    vertical: SIDE_HEIGHTS,
  },
  front: {
    id: 'front',
    title: 'Вид спереди',
    image: IMAGE,
    src: SRC,
    crop: [2060, 60, 2490, 640],
    horizontal: {
      axis: 'z',
      anchors: [
        [2087, 1250],
        [2464, -1250],
      ],
      calibration: 'линии бортов ниже пояса по размеру 2500; правый борт машины на виде слева',
    },
    vertical: SIDE_HEIGHTS,
  },
  rear: {
    id: 'rear',
    title: 'Вид сзади',
    image: IMAGE,
    src: SRC,
    crop: [2060, 880, 2490, 1400],
    horizontal: {
      axis: 'z',
      anchors: [
        [2086.5, -1250],
        [2464, 1250],
      ],
      calibration: 'линии бортов ниже пояса; ширина 2500 напечатана на виде спереди',
    },
    vertical: REAR_HEIGHTS,
  },
  plan: {
    id: 'plan',
    title: 'План салона',
    image: IMAGE,
    src: SRC,
    crop: [150, 960, 1980, 1400],
    horizontal: {
      axis: 'x',
      anchors: [
        [178, -3402],
        [1945, 8307],
      ],
      calibration: 'наружные линии задней и лобовой стенок, длина по контуру кузова 11 709',
    },
    vertical: {
      axis: 'z',
      anchors: [
        [987, -1250],
        [1362.5, 1250],
      ],
      calibration: 'наружные линии бортов по ширине 2500; правый борт машины на плане снизу',
    },
    note: 'Высота разреза на чертеже не указана.',
  },
};

function interpolate(pairs: readonly (readonly [number, number])[], value: number): number {
  let [fromA, toA] = pairs[0] ?? [0, 0];
  let [fromB, toB] = pairs[1] ?? [1, 1];
  for (let i = 1; i < pairs.length - 1 && value > fromB; i += 1) {
    [fromA, toA] = [fromB, toB];
    [fromB, toB] = pairs[i + 1] ?? [fromB, toB];
  }
  return toA + ((value - fromA) * (toB - toA)) / (fromB - fromA);
}

/** A pixel coordinate of the image as millimetres of the project frame. */
export function viewAxisToMm(axis: ViewAxis, px: number): number {
  return interpolate(axis.anchors, px);
}

/** Millimetres of the project frame as a pixel coordinate of the image. */
export function viewAxisToPx(axis: ViewAxis, mm: number): number {
  const pairs = axis.anchors.map(([px, value]) => [value, px] as const);
  const ascending = (pairs[0]?.[0] ?? 0) <= (pairs[1]?.[0] ?? 0) ? pairs : [...pairs].reverse();
  return interpolate(ascending, mm);
}

/** A printed dimension of the drawing against the same distance measured in the calibrated view. */
export interface DrawingScaleCheck {
  readonly view: DrawingViewId;
  readonly what: string;
  readonly printedMm: number;
  readonly measuredMm: number;
}

/**
 * How well the drawing agrees with its own numbers once the views are calibrated. The interior
 * heights come out 1,7 % short and the pole height does not fit at all: the redraw of 2009 is not
 * a factory document, and the book's numbers win wherever a dimension is printed.
 */
export const drawingScaleChecks: readonly DrawingScaleCheck[] = [
  { view: 'side-right', what: 'высота порога у заднего торца', printedMm: 630, measuredMm: 628 },
  { view: 'side-right', what: 'высота у лобовой части', printedMm: 805, measuredMm: 801 },
  { view: 'side-right', what: 'высота салона от пола', printedMm: 2008, measuredMm: 1974 },
  { view: 'side-right', what: 'высота окна', printedMm: 980, measuredMm: 964 },
  { view: 'side-right', what: 'от пола до низа окна', printedMm: 800, measuredMm: 784 },
  { view: 'side-right', what: 'высота с опущенными штангами', printedMm: 3347, measuredMm: 3462 },
  { view: 'plan', what: 'ширина по внутренним линиям бортов', printedMm: 2362, measuredMm: 2403 },
  // the plan prints «~2550» between lines three pixels outside the walls (mouldings and arch lips):
  // with the walls taken 2500 mm apart, as the book has it, that distance comes out right
  { view: 'plan', what: 'ширина по выступающим деталям', printedMm: 2550, measuredMm: 2543 },
  { view: 'plan', what: 'от оси кузова до оси рулевой колонки', printedMm: 694, measuredMm: 703 },
  { view: 'plan', what: 'ширина проёма задней двери', printedMm: 1420, measuredMm: 1430 },
];
