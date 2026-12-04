// Saloon: seats, windows, floor and fittings (extract 01, sections 2.3, 2.4 and 4.3).
import { fromSource } from '../core/quantity';
import { book, dim, type ParamEntry } from './refs';

const FIG1 = '1';

export const saloonParams: readonly ParamEntry[] = [
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.seat-places',
      'Число мест для сидения',
      30,
      'pcs',
      'document',
      book(7, undefined, 'также с. 19'),
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.seat-blocks-double',
      'Число двухместных сидений',
      13,
      'pcs',
      'document',
      book(19),
      {
        note: 'Рис. 10 показывает другой состав (15 длинных блоков и 2 одноместных, это 32 места): расхождение не разрешено, действует текст, см. открытый вопрос k2-seat-layout.',
      },
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.seat-blocks-single',
      'Число одноместных сидений',
      4,
      'pcs',
      'document',
      book(19),
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.seat-housing-double',
      'Двухместные сиденья на надколёсных кожухах',
      6,
      'pcs',
      'document',
      book(19),
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.seat-housing-single',
      'Одноместные сиденья на надколёсных кожухах',
      2,
      'pcs',
      'document',
      book(19),
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.seat-platform-double',
      'Двухместные сиденья на помостах',
      2,
      'pcs',
      'document',
      book(19),
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.seat-pitch-left',
      'Шаг сидений на левом борту',
      720,
      'mm',
      'drawing',
      book(6, FIG1, 'план: 5 х 720 = 3600'),
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.seat-height-housing',
      'Высота подушки сиденья над кожухом',
      460,
      'mm',
      'reconstruction',
      book(6, FIG1),
      {
        note: 'Стрелка у кожуха; от какой линии отсчитано, не подписано.',
      },
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.aisle-narrow',
      'Ширина прохода у задних и передних сидений',
      600,
      'mm',
      'drawing',
      book(6, FIG1, 'план'),
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.aisle-middle-door',
      'Ширина прохода в зоне средней двери',
      962,
      'mm',
      'drawing',
      book(6, FIG1, 'план'),
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.window-length',
      'Длина окна',
      1390,
      'mm',
      'drawing',
      book(6, FIG1, 'вид справа'),
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.window-height',
      'Высота окна',
      980,
      'mm',
      'drawing',
      book(6, FIG1, 'вид справа'),
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.window-sill',
      'Высота низа окна над полом',
      800,
      'mm',
      'drawing',
      book(6, FIG1, 'вид справа'),
    ),
  ),
  dim(
    'saloon',
    false,
    fromSource(
      'saloon.window-top-from-floor',
      'Размер 2008 от линии пола вверх',
      2008,
      'mm',
      'reconstruction',
      book(6, FIG1, 'вид справа'),
      {
        note: 'Число читается точно; вывод: от пола до верхней кромки окон или потолка.',
      },
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.windows-right-large',
      'Число больших окон правого борта между дверями',
      4,
      'pcs',
      'reconstruction',
      book(6, FIG1, 'вид справа', 'также рис. 19 и 21 и чертёж [Ч]'),
      {
        note: 'Вывод по чертежам: по два в каждом промежутке; плюс узкое глухое окно кабины и остекление створок.',
      },
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.windows-left',
      'Число салонных окон левого борта',
      6,
      'pcs',
      'reconstruction',
      book(30, '21'),
      {
        note: 'Вывод по рис. 21 (на нём семь окон: шесть салонных и окно кабины); плюс узкое заднее угловое окно.',
      },
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.standing-area',
      'Площадь пола для стоящих пассажиров с подножками',
      11.78,
      'm2',
      'document',
      book(7),
    ),
  ),
  dim(
    'saloon',
    false,
    fromSource(
      'saloon.floor-plywood',
      'Толщина щитов пола',
      10,
      'mm',
      'document',
      book(17, undefined, 'фанера ФБС, также с. 8, 18'),
    ),
  ),
  dim(
    'saloon',
    false,
    fromSource(
      'saloon.platform-plywood',
      'Толщина настила переднего левого помоста',
      5,
      'mm',
      'document',
      book(18),
    ),
  ),
  dim(
    'saloon',
    false,
    fromSource(
      'saloon.lining-thickness',
      'Толщина внутренней обшивки бортов',
      4,
      'mm',
      'document',
      book(19),
    ),
  ),
  dim(
    'saloon',
    false,
    fromSource(
      'saloon.ceiling-thickness',
      'Толщина потолочного пластика',
      1.6,
      'mm',
      'document',
      book(19),
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource('saloon.ticket-machines', 'Число касс', 2, 'pcs', 'document', book(19)),
  ),
  dim(
    'saloon',
    true,
    fromSource('saloon.validators', 'Число компостеров', 2, 'pcs', 'document', book(19)),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.ceiling-lamps',
      'Число плафонов салона',
      12,
      'pcs',
      'document',
      book(19, undefined, 'выписка 04, п. 11: у машины позднего выпуска 1974-1975 годов'),
      {
        note: 'Машины с ноября 1975 года несут 11 плафонов; книга описывает 12.',
      },
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.loudspeakers',
      'Число громкоговорителей салона',
      4,
      'pcs',
      'document',
      book(22, undefined, 'два вверху перегородки кабины; по одному над средней и задней дверями'),
      {
        note: 'До января 1974 года их было шесть.',
      },
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.partition-parts',
      'Число частей перегородки кабины',
      3,
      'pcs',
      'document',
      book(21),
    ),
  ),
  dim(
    'saloon',
    true,
    fromSource(
      'saloon.glass-hammers',
      'Число молотков для стёкол',
      5,
      'pcs',
      'document',
      book(28, undefined, '3 на левом борту, 2 на правом'),
    ),
  ),
];
