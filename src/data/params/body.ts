// Overall dimensions of the body (extract 01, sections 2.1 and 2.3). Millimetres as in the source.
// A value read from a figure with dimensions is «drawing»; a value whose meaning the extract marks
// as «вывод» or «неуверенно» is a reconstruction and is tied to its open question
// (`questionLinks.ts`). Where the drawing [Ч] and the book disagree, the book rules.
import { fromSource } from '../core/quantity';
import { book, dim, drawing, type ParamEntry } from './refs';

const FIG1 = '1';

export const bodyOverall: readonly ParamEntry[] = [
  dim(
    'body',
    true,
    fromSource('body.length', 'Габаритная длина', 11888, 'mm', 'drawing', book(6, FIG1), {
      note: 'Габарит с бамперами; чертёж [Ч] даёт то же число.',
    }),
  ),
  dim(
    'body',
    true,
    fromSource('body.wheelbase', 'Колёсная база', 6025, 'mm', 'drawing', book(6, FIG1), {
      note: 'Сайт eltroll2 называет базу 6200 мм: этого числа нет на рис. 1, действует книга.',
    }),
  ),
  dim(
    'body',
    true,
    fromSource('body.rear-overhang', 'Задний свес', 3402, 'mm', 'drawing', book(6, FIG1), {
      note: 'От оси заднего моста до заднего контура кузова.',
    }),
  ),
  dim(
    'body',
    true,
    fromSource('body.front-overhang', 'Передний свес', 2282, 'mm', 'drawing', book(6, FIG1), {
      note: 'От оси переднего моста до переднего контура кузова.',
    }),
  ),
  dim(
    'body',
    true,
    fromSource('body.width', 'Габаритная ширина', 2500, 'mm', 'drawing', book(6, FIG1), {
      note: 'Чертёж [Ч] подписывает на плане около 2550: действует книга.',
    }),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.height-poles-down',
      'Высота до конца опущенных штанг',
      3347,
      'mm',
      'drawing',
      book(6, FIG1, 'стрелка до конца штанги'),
      {
        note: 'Сайт называет 3355 мм: действует книга.',
      },
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.track-front',
      'Колея передних колёс по следу',
      2006,
      'mm',
      'drawing',
      book(6, FIG1),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.track-rear',
      'Колея задних колёс по следу',
      1710,
      'mm',
      'drawing',
      book(6, FIG1),
      {
        note: 'Распознавание текста даёт 1700, на изображении страницы читается 1710.',
      },
    ),
  ),
  dim(
    'body',
    false,
    fromSource('body.approach-angle', 'Угол въезда и съезда', 7, 'deg', 'drawing', book(6, FIG1)),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.width-plan-inner',
      'Второй размер ширины на плане',
      2362,
      'mm',
      'reconstruction',
      book(6, FIG1),
      {
        note: 'Число читается точно, но подписи нет: вероятно ширина по внутреннему контуру.',
      },
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.width-mirrors',
      'Ширина по зеркалам',
      2760,
      'mm',
      'reconstruction',
      book(6, FIG1),
      {
        note: 'Число читается точно, смысл (вид спереди) - вывод.',
      },
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.height-front',
      'Высота по лобовой части',
      2857,
      'mm',
      'reconstruction',
      book(6, FIG1),
      {
        note: 'Число читается точно; вывод: верх лобовой части или маршрутного указателя.',
      },
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.height-roof-pedestal',
      'Высота по крыше с постаментом',
      2984,
      'mm',
      'reconstruction',
      book(6, FIG1),
      {
        note: 'Вид сзади; вывод: верх постамента на крыше.',
      },
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.clearance-front-bumper',
      'Просвет под передним бампером',
      227,
      'mm',
      'reconstruction',
      book(6, FIG1),
      {
        note: 'Подпись на виде спереди не раскрыта.',
      },
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.clearance-rear-bumper',
      'Просвет под задним бампером',
      170,
      'mm',
      'reconstruction',
      book(6, FIG1),
      {
        note: 'Подпись на виде сзади не раскрыта.',
      },
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.edge-front',
      'Высота нижней кромки спереди',
      805,
      'mm',
      'reconstruction',
      book(6, FIG1),
      {
        note: 'Вид сбоку; отсчёт не подписан.',
      },
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.edge-rear-step',
      'Высота нижней кромки у заднего торца',
      630,
      'mm',
      'reconstruction',
      book(6, FIG1),
      {
        note: 'Вид сбоку, по ступени; отсчёт не подписан.',
      },
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.rear-bumper-offset',
      'Размер 585 у заднего торца',
      585,
      'mm',
      'reconstruction',
      book(6, FIG1),
      {
        note: 'По чертежу вынос у заднего бампера, горизонтальный размер; смысл не подписан.',
      },
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.edge-side',
      'Высота нижней кромки борта у порога средней двери',
      320,
      'mm',
      'reconstruction',
      book(6, FIG1),
      {
        note: 'Отсчёт не подписан; служит началом счёта высот ступеней средней двери.',
      },
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.edge-side-hatches',
      'Высота нижней кромки борта у боковых люков',
      350,
      'mm',
      'reconstruction',
      book(6, FIG1),
      {
        note: 'Отсчёт не подписан.',
      },
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.rear-sill',
      'Высота заднего порога',
      330,
      'mm',
      'reconstruction',
      drawing('только на перерисовке 2009 года'),
      {
        note: 'В книге этого размера нет; найден только на чертеже [Ч].',
      },
    ),
  ),
];

export const bodyConstruction: readonly ParamEntry[] = [
  dim(
    'body',
    false,
    fromSource(
      'body.skin-thickness',
      'Толщина наружной обшивки',
      1,
      'mm',
      'document',
      book(13, undefined, 'также с. 15, 16'),
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.skin-weld-pitch',
      'Шаг точечной сварки обшивки',
      30,
      'mm',
      'document',
      book(13),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.base-truss-count',
      'Число поперечных ферм основания',
      8,
      'pcs',
      'document',
      book(12, '3'),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.base-longeron-count',
      'Число лонжеронов основания',
      2,
      'pcs',
      'document',
      book(12, '3'),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.base-drop',
      'Понижение основания за осью заднего моста',
      175,
      'mm',
      'document',
      book(12),
      {
        note: 'По верхнему поясу; в данных пола задней площадки отсчитывается от высоты пола впереди оси.',
      },
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.profile-large-side',
      'Сторона основного профиля каркаса',
      40,
      'mm',
      'document',
      book(8, undefined, 'профили 40х40 и 40х28; также с. 12-13'),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.profile-small-side',
      'Малая сторона прямоугольного профиля каркаса',
      28,
      'mm',
      'document',
      book(12, undefined, 'профиль 40х28'),
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.pillar-wall',
      'Стенка стойки боковины',
      3,
      'mm',
      'document',
      book(13, undefined, 'труба 40х40х3'),
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.rail-wall',
      'Стенка надоконного и подоконного поясов',
      2.5,
      'mm',
      'document',
      book(13, undefined, 'труба 40х40х2,5'),
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.lower-rail-wall',
      'Стенка нижнего обвязочного пояса',
      1.5,
      'mm',
      'document',
      book(13, undefined, 'труба 40х28х1,5'),
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'body.glass-thickness',
      'Толщина стекла',
      5,
      'mm',
      'document',
      book(22, undefined, 'закалённое стекло, также с. 9'),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.step-count-front',
      'Число ступеней передней двери',
      2,
      'pcs',
      'document',
      book(18, '6'),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.step-count-middle',
      'Число ступеней средней двери',
      2,
      'pcs',
      'document',
      book(18, '6'),
    ),
  ),
  dim(
    'body',
    true,
    fromSource(
      'body.step-count-rear',
      'Число ступеней задней двери',
      1,
      'pcs',
      'document',
      book(18, '6'),
    ),
  ),
  dim(
    'body',
    false,
    fromSource('body.bumper-sheet', 'Толщина листа бампера', 4, 'mm', 'document', book(27)),
  ),
  dim(
    'body',
    false,
    fromSource(
      'roof.walkway-thickness',
      'Толщина диэлектрической дорожки на крыше',
      6,
      'mm',
      'document',
      book(27),
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'roof.ladder-pipe-diameter',
      'Наружный диаметр трубы ограждения и лестницы',
      20,
      'mm',
      'document',
      book(27),
      {
        note: 'Толщина стенки в распознанном тексте читается неуверенно: см. roof.ladder-pipe-wall.',
      },
    ),
  ),
  dim(
    'body',
    false,
    fromSource(
      'roof.ladder-pipe-wall',
      'Стенка трубы ограждения и лестницы',
      2,
      'mm',
      'reconstruction',
      book(27),
      {
        note: 'Запись «20х...2» читается неуверенно.',
      },
    ),
  ),
];
