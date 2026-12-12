// The comparison sheets of the stage «отделка лобовой части» (plan, section 7.6; features of the
// stage in docs/acceptance.md, photographs in docs/research/04, section 13.3). File names only: the
// drawing and the photographs are other people's pixels and stay on the owner's machine.
import type { DrawingViewId } from './drawingViews';
import { REBUILT_4409_NOTE, type FormSample } from './formSamples';

/** Two sheets against the drawing, six against photographs. */
export const FRONT_SHEET_IDS = [
  'front-end-view',
  'front-end-side',
  'front-end-face',
  'front-end-right',
  'front-end-left',
  'front-end-details',
  'front-end-above',
  'front-end-profile',
] as const;
export type FrontSheetId = (typeof FRONT_SHEET_IDS)[number];

/** The figures of the book that show the front end; the book itself is not reproduced. */
export const FRONT_BOOK_FIGURES =
  'Книга [К]: рис. 1 (стр. 6, общий вид с размерами), рис. 2 (стр. 8, кузов)';

/**
 * Where the camera of a photo sheet stands. eye: a person `distanceM` from the nearest corner of
 * the front end, `offAxisDeg` off the long axis (positive towards the door side). close: a look at
 * a box of the frame (millimetres: x0, y0, z0, x1, y1, z1) from an azimuth off the long axis.
 */
export type FrontCamera =
  | { readonly kind: 'eye'; readonly offAxisDeg: number; readonly distanceM: number }
  | {
      readonly kind: 'close';
      readonly boxMm: readonly [number, number, number, number, number, number];
      readonly offAxisDeg: number;
      readonly elevationDeg: number;
    };

export interface FrontSheet {
  readonly id: FrontSheetId;
  readonly title: string;
  readonly kind: 'drawing' | 'photos';
  /** A drawing sheet: the view and the part of it the sheet shows, pixels of the image. */
  readonly view?: DrawingViewId;
  readonly crop?: readonly [number, number, number, number];
  readonly camera?: FrontCamera;
  readonly samples: readonly FormSample[];
}

const early = (what: string): string => `ранняя машина: ${what}`;

export const frontSheets: readonly FrontSheet[] = [
  {
    id: 'front-end-view',
    title: 'Вид спереди по чертежу',
    kind: 'drawing',
    view: 'front',
    crop: [2060, 110, 2500, 600],
    samples: [],
  },
  {
    id: 'front-end-side',
    title: 'Вид справа по чертежу, лобовая часть',
    kind: 'drawing',
    view: 'side-right',
    crop: [1860, 110, 1990, 600],
    samples: [],
  },
  {
    id: 'front-end-face',
    title: 'Спереди, почти по оси',
    kind: 'photos',
    camera: { kind: 'eye', offAxisDeg: 15, distanceM: 6.5 },
    samples: [
      {
        file: '1461072.jpg',
        machine: 'Владивосток, № 105',
        shows: 'спереди близко: стёкла, короб маршрута, фары, эмблема, бампер с площадками',
      },
      {
        file: '1102398.jpg',
        machine: 'Чебоксары, № 175, 1974',
        shows: 'спереди справа: короб, стёкла, выштамповка без ободка, зеркало, бампер',
      },
      {
        file: '1503104.jpg',
        machine: 'Чебоксары, № 117, 1972',
        shows: 'спереди: короб маршрута, стёкла, выштамповки при снятых фарах; бампера нет',
        note: early('светлая отбортовка вокруг выштамповки, перекрашена'),
      },
    ],
  },
  {
    id: 'front-end-right',
    title: 'Спереди справа, в три четверти',
    kind: 'photos',
    camera: { kind: 'eye', offAxisDeg: 37, distanceM: 6.5 },
    samples: [
      {
        file: '1408715.jpg',
        machine: 'Москва, № 4004, 1975',
        shows: 'цветной: окраска, принятая для модели; обхват угла бампером, зеркало',
      },
      {
        file: '2002415.jpg',
        machine: 'Одесса, № 499, 1975',
        shows: 'цветной: короб маршрута и стёкла, окраска клином, красный бампер',
      },
      {
        file: '640494.jpg',
        machine: 'Москва, № 4186, 1973',
        shows: 'близко: стёкла, средняя стойка, молдинг, зеркало, бампер',
        note: early('светлая отбортовка вокруг выштамповки'),
      },
    ],
  },
  {
    id: 'front-end-left',
    title: 'Спереди слева, в три четверти',
    kind: 'photos',
    camera: { kind: 'eye', offAxisDeg: -33, distanceM: 6.5 },
    samples: [
      {
        file: '2078335.jpg',
        machine: 'Челябинск, № 425, 1974',
        shows: 'левое зеркало, стёкла, короб маршрута, тёмный бампер',
      },
      {
        file: '651969.jpg',
        machine: 'Ташкент, № 1048, снимок 1977',
        shows: 'оба зеркала, выштамповки без ободка, площадки на бампере',
      },
      {
        file: '2113247.jpg',
        machine: 'Санкт-Петербург, № 4409',
        shows: 'цветной: оба зеркала, окраска клином',
        note: REBUILT_4409_NOTE,
      },
    ],
  },
  {
    id: 'front-end-details',
    title: 'Эмблема, фара и бампер крупно',
    kind: 'photos',
    camera: {
      kind: 'close',
      boxMm: [8250, 330, -250, 8380, 1500, 1150],
      offAxisDeg: 8,
      elevationDeg: 4,
    },
    samples: [
      {
        file: '1897121.jpg',
        machine: 'Тольятти, № 161, 1975',
        shows: 'крупно: эмблема, фара в выштамповке, рифлёная площадка, щель над бампером',
      },
      {
        file: '2078334.jpg',
        machine: 'Челябинск, № 425, 1974',
        shows: 'резкий снимок лобовой части: выштамповка, эмблема, молдинг, зеркало',
      },
    ],
  },

  {
    id: 'front-end-above',
    title: 'Сверху. Свод, стёкла, пояс и бампер',
    kind: 'photos',
    camera: {
      kind: 'close',
      boxMm: [7660, 340, -1340, 8400, 2860, 1340],
      offAxisDeg: 18,
      elevationDeg: 36,
    },
    samples: [
      {
        file: '837876.jpg',
        machine: 'Краснодар, № 257, 1974',
        shows: 'сверху справа видны изгиб лба и угол стёкол, молдинг под ними и линия бампера',
      },
      {
        file: '99890.jpg',
        machine: 'Херсон, № 171, 1972',
        shows: 'сверху слева видны переход короба в свод и контур крыши над стёклами',
        note: early('использован только силуэт'),
      },
      {
        file: '568177.jpg',
        machine: 'Челябинск, № 416, 1974',
        shows: 'сверху справа видны кромка крыши, стойка и угол бампера',
      },
    ],
  },
  {
    id: 'front-end-profile',
    title: 'От стекла к борту. Стойка, молдинг и торец бампера',
    kind: 'photos',
    camera: {
      kind: 'close',
      boxMm: [7580, 280, -280, 8400, 2870, 1380],
      offAxisDeg: 68,
      elevationDeg: 2,
    },
    samples: [
      {
        file: '511640.jpg',
        machine: 'Одесса, № 504, 1975',
        shows: 'справа видны угол стекла, стойка, посадка фары, бампер и серьга',
      },
      {
        file: '1692707.jpg',
        machine: 'Вологда, № 04, 1975',
        shows: 'почти в профиль видны выступ указателя, передний свес и проушина под бампером',
      },
      {
        file: '882936.jpg',
        machine: 'Оренбург, № 61',
        shows:
          'с противоположной стороны видны нижний край стекла, короткий поворот молдинга и кронштейн зеркала',
      },
    ],
  },
];

export function frontSheet(id: FrontSheetId): FrontSheet {
  const sheet = frontSheets.find((item) => item.id === id);
  if (sheet === undefined) throw new Error(`no comparison sheet ${id}`);
  return sheet;
}
