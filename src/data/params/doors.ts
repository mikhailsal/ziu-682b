// Passenger doors (extract 01, sections 2.4, 3.4 and 4.1). Longitudinal positions of the doors are
// read from the plan of figure 1 with an error of about 100 mm, so they are reconstructions tied to
// the open question body-door-positions; the project-frame positions are derived in `layout.ts`.
import { calibrated, fromSource } from '../core/quantity';
import { book, dim, type ParamEntry } from './refs';

const FIG1 = '1';

export const doorParams: readonly ParamEntry[] = [
  dim(
    'body',
    true,
    fromSource(
      'door.count',
      'Число пассажирских дверей',
      3,
      'pcs',
      'document',
      book(8, undefined, 'также с. 22'),
      {
        note: 'Все справа.',
      },
    ),
  ),
  dim(
    'body',
    true,
    fromSource('door.front-leaves', 'Число створок передней двери', 2, 'pcs', 'document', book(22)),
  ),
  dim(
    'body',
    true,
    fromSource('door.middle-leaves', 'Число створок средней двери', 4, 'pcs', 'document', book(22)),
  ),
  dim(
    'body',
    true,
    fromSource('door.rear-leaves', 'Число створок задней двери', 4, 'pcs', 'document', book(22)),
  ),
  dim(
    'body',
    true,
    fromSource(
      'door.rear-opening',
      'Ширина проёма задней двери',
      1420,
      'mm',
      'drawing',
      book(6, FIG1, 'план'),
      {
        note: 'Тот же размер на чертеже [Ч].',
      },
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'door.middle-opening',
      'Ширина проёма средней двери',
      1420,
      'mm',
      'drawing',
      book(6, FIG1, 'план'),
      {
        note: 'На виде сбоку подписано 1430: по плану принято 1420.',
      },
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'door.front-opening',
      'Ширина проёма передней двери',
      825,
      'mm',
      'drawing',
      book(6, FIG1, 'план'),
      {
        note: 'На виде сбоку подписано 830: по плану принято 825.',
      },
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'door.rear-leaf-height',
      'Высота створок задней двери',
      2117,
      'mm',
      'drawing',
      book(6, FIG1, 'вид сбоку'),
      {
        note: 'Единственная подписанная высота двери.',
      },
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'door.middle-leaf-height',
      'Высота створок средней двери',
      2117,
      'mm',
      'reconstruction',
      book(6, FIG1, 'вид сбоку'),
      {
        note: 'В источниках не подписана; на чертеже видна примерно та же высота, что у задней двери (вывод).',
      },
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'door.front-leaf-height',
      'Высота створок передней двери',
      2117,
      'mm',
      'reconstruction',
      book(6, FIG1, 'вид сбоку'),
      {
        note: 'В источниках не подписана; принята высота задней двери (вывод).',
      },
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'door.rear-start-from-contour',
      'Задний край проёма задней двери от заднего контура',
      830,
      'mm',
      'reconstruction',
      book(6, FIG1, 'план', 'выписка 01, п. 4.1: измерение по плану, около +-100 мм'),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'door.rear-end-from-contour',
      'Передний край проёма задней двери от заднего контура',
      2250,
      'mm',
      'reconstruction',
      book(6, FIG1, 'план', 'выписка 01, п. 4.1'),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'door.middle-start-from-contour',
      'Задний край проёма средней двери от заднего контура',
      5790,
      'mm',
      'reconstruction',
      book(6, FIG1, 'план', 'выписка 01, п. 4.1'),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'door.middle-end-from-contour',
      'Передний край проёма средней двери от заднего контура',
      7210,
      'mm',
      'reconstruction',
      book(6, FIG1, 'план', 'выписка 01, п. 4.1'),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'door.front-start-from-contour',
      'Задний край проёма передней двери от заднего контура',
      10330,
      'mm',
      'reconstruction',
      book(6, FIG1, 'план', 'выписка 01, п. 4.1'),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'door.front-end-from-contour',
      'Передний край проёма передней двери от заднего контура',
      11090,
      'mm',
      'reconstruction',
      book(6, FIG1, 'план', 'выписка 01, п. 4.1'),
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'door.middle-step-lower',
      'Подъём между ступенями средней двери',
      237,
      'mm',
      'reconstruction',
      book(6, FIG1, 'вид сбоку, пунктирные размеры'),
      {
        note: 'Число читается точно, смысл в тексте не подписан (вывод).',
      },
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'door.middle-step-upper',
      'Подъём от второй ступени до пола',
      235,
      'mm',
      'reconstruction',
      book(6, FIG1, 'вид сбоку, пунктирные размеры'),
      {
        note: 'Число читается точно, смысл в тексте не подписан (вывод).',
      },
    ),
  ),
  dim(
    'body',
    false,
    calibrated(
      'door.leaf-open-angle',
      'Угол поворота ведущей створки при открытой двери',
      85,
      'deg',
      'оценка по рис. 14 и 17: пара складывается к стойке',
      {
        note: 'Оценка: источники называют только ход тяг, не угол створки. Применяется в позе створок.',
      },
    ),
  ),
];
