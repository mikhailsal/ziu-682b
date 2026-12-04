// Positions in the project frame (origin under the middle of the rear axle, X forward, Y up, Z to the
// door side) and the estimates that the sources do not give: roof hatches, the cab partition and the
// travel of the inspection actions. Longitudinal values of the sources counted from the rear contour
// are converted by subtracting the rear overhang (plan, section 7.1).
import { calibrated, derived, fromSource } from '../core/quantity';
import { book, dim, plain, type ParamEntry } from './refs';

type Edge = 'rear' | 'middle' | 'front';
const DOORS: readonly Edge[] = ['rear', 'middle', 'front'];
const DOOR_TITLE: Readonly<Record<Edge, string>> = {
  rear: 'задней',
  middle: 'средней',
  front: 'передней',
};
const FROM_CONTOUR: Readonly<Record<Edge, readonly [number, number]>> = {
  rear: [830, 2250],
  middle: [5790, 7210],
  front: [10330, 11090],
};

function doorEdges(): ParamEntry[] {
  const entries: ParamEntry[] = [];
  for (const door of DOORS) {
    const [start, end] = FROM_CONTOUR[door];
    for (const side of ['start', 'end'] as const) {
      const sourceId = `door.${door}-${side}-from-contour`;
      entries.push(
        plain(
          derived(
            `door.${door}-${side}-x`,
            `Продольная координата ${side === 'start' ? 'заднего' : 'переднего'} края проёма ${DOOR_TITLE[door]} двери`,
            (side === 'start' ? start : end) - 3402,
            'mm',
            'reconstruction',
            [sourceId, 'body.rear-overhang'],
            `${sourceId} - body.rear-overhang`,
            { note: 'Положение читается с плана рис. 1 с погрешностью около 100 мм.' },
          ),
        ),
      );
    }
  }
  return entries;
}

const OUT_OF_SOURCES = 'Оценка: в источниках нет.';
const FIG21 = 'Вывод по масштабу рис. 21.';

function hatchFromFront(n: number | 'cab', mm: number, title: string): ParamEntry {
  const id = n === 'cab' ? 'roof.hatch-cab-from-front' : `roof.hatch-${String(n)}-from-front`;
  return dim(
    'body',
    true,
    fromSource(
      id,
      `${title}: расстояние от переднего контура`,
      mm,
      'mm',
      'reconstruction',
      book(30, '21'),
      {
        note: n === 'cab' ? `${FIG21} Книга называет люк кабины только текстом (с. 30).` : FIG21,
      },
    ),
  );
}

export const layoutParams: readonly ParamEntry[] = [
  plain(
    derived(
      'layout.rear-contour-x',
      'Задний контур кузова по оси X',
      -3402,
      'mm',
      'drawing',
      ['body.rear-overhang'],
      '-body.rear-overhang',
    ),
  ),
  plain(
    derived(
      'layout.front-axle-x',
      'Передний мост по оси X',
      6025,
      'mm',
      'drawing',
      ['body.wheelbase'],
      'body.wheelbase',
    ),
  ),
  plain(
    derived(
      'layout.front-contour-x',
      'Передний контур кузова по оси X',
      8307,
      'mm',
      'drawing',
      ['body.wheelbase', 'body.front-overhang'],
      'body.wheelbase + body.front-overhang',
      {
        note: 'Без остатка длины 179 мм, который относится к бамперам (открытый вопрос body-bumper-remainder).',
      },
    ),
  ),
  plain(
    derived(
      'layout.door-plane-z',
      'Плоскость дверей по оси Z',
      1250,
      'mm',
      'drawing',
      ['body.width'],
      'body.width / 2',
    ),
  ),
  ...doorEdges(),
  dim(
    'saloon',
    true,
    derived(
      'saloon.floor-height',
      'Высота пола салона над дорогой',
      792,
      'mm',
      'reconstruction',
      ['body.edge-side', 'door.middle-step-lower', 'door.middle-step-upper'],
      'body.edge-side + door.middle-step-lower + door.middle-step-upper',
      {
        note: 'Порог 320 плюс две ступени 237 и 235 по пунктирным размерам рис. 1 (открытый вопрос body-middle-steps).',
      },
    ),
  ),
  hatchFromFront('cab', 500, 'Люк кабины'),
  hatchFromFront(1, 1700, 'Люк салона 1'),
  hatchFromFront(2, 3200, 'Люк салона 2'),
  hatchFromFront(3, 7800, 'Люк салона 3'),
  hatchFromFront(4, 9300, 'Люк салона 4'),
  dim(
    'body',
    true,
    fromSource(
      'roof.hatch-count',
      'Число вентиляционных люков крыши',
      5,
      'pcs',
      'reconstruction',
      book(30, '21', 'текст с. 17 и 31 называет четыре проёма'),
      {
        note: 'Расхождение разобрано: четыре проёма текста это люки салона, пятый нарисован на рис. 21 над кабиной (вывод; вопрос k2-roof-hatch-count).',
      },
    ),
  ),
  dim(
    'body',
    false,
    calibrated(
      'roof.hatch-length',
      'Длина проёма люка крыши',
      700,
      'mm',
      'оценка: рамка проёма 60х40 по с. 17, размер проёма не назван',
      { note: OUT_OF_SOURCES },
    ),
  ),
  dim(
    'body',
    false,
    calibrated(
      'roof.hatch-width',
      'Ширина проёма люка крыши',
      500,
      'mm',
      'оценка: рамка проёма 60х40 по с. 17, размер проёма не назван',
      { note: OUT_OF_SOURCES },
    ),
  ),
  dim(
    'body',
    false,
    calibrated(
      'roof.hatch-open-angle',
      'Угол подъёма крышки люка крыши',
      30,
      'deg',
      'оценка по рис. 22: рычажный механизм, ход не назван',
      { note: OUT_OF_SOURCES },
    ),
  ),
  dim(
    'body',
    false,
    calibrated(
      'roof.hatch-surface-y',
      'Высота поверхности крыши над проёмами люков',
      2780,
      'mm',
      'оценка: между высотой по лобовой части и высотой по постаменту',
      { note: 'Оценка: см. открытые вопросы body-front-height-2857 и body-roof-height-2984.' },
    ),
  ),
  dim(
    'cab',
    true,
    calibrated(
      'cab.partition-x',
      'Положение перегородки кабины по оси X',
      6800,
      'mm',
      'оценка по плану рис. 1: у заднего края передней двери',
      { note: 'Оценка; открытый вопрос body-cabin-partition.' },
    ),
  ),
  dim(
    'cab',
    true,
    calibrated(
      'cab.door-width',
      'Ширина сдвижной двери кабины',
      600,
      'mm',
      'оценка по рис. 10: средняя часть перегородки',
      { note: 'Оценка: размер в источниках не назван.' },
    ),
  ),
  dim(
    'cab',
    false,
    calibrated(
      'cab.door-travel',
      'Ход сдвижной двери кабины',
      550,
      'mm',
      'оценка: дверь отходит на свою ширину за правую часть перегородки',
      { note: 'Оценка: с. 8 и 21 книги ход не называют.' },
    ),
  ),
  dim(
    'body',
    false,
    calibrated(
      'hatch.side-lid-open-angle',
      'Угол раскрытия крышки бортового люка',
      75,
      'deg',
      'оценка по рис. 4 и 5: рычажный фиксатор держит крышку открытой',
      { note: OUT_OF_SOURCES },
    ),
  ),
  dim(
    'body',
    false,
    calibrated(
      'hatch.floor-lid-lift',
      'Подъём снятой крышки люка пола',
      150,
      'mm',
      'оценка: крышка на винтах снимается вверх',
      { note: OUT_OF_SOURCES },
    ),
  ),
];
