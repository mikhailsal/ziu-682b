// Dated changes of the ЗиУ-682Б and its successors, 1970-1991 (extract 04, section 2; plan, section 3.1).
// The model shows one car, the sample of the book of 1977; this table feeds the section «Что менялось
// по годам». A record resting on one secondary source carries `singleSource` and the class
// «реконструкция»; the forum of transphoto.org is one author and counts as a single source.
import type { Fidelity } from './core/quantity';
import { ref } from './params/refs';
import type { SourceRef } from './core/sources';

export interface ProductionChange {
  readonly id: string;
  /** Year, month and year, or a range as the source gives it. */
  readonly date: string;
  readonly change: string;
  readonly visible: boolean;
  /** Which series the change belongs to: the 682Б, a later one or a trial one. */
  readonly series: 'prototype' | '682B-early' | '682B' | 'later' | 'trial';
  readonly source: SourceRef;
  readonly fidelity: Fidelity;
  readonly singleSource: boolean;
  readonly note?: string;
}

const FORUM = ref('web', undefined, undefined, 'форум transphoto.org, тема 1257');
const CATALOGUE = ref(
  'web',
  undefined,
  undefined,
  'каталог transphoto.org, модель 384, и подписи к снимкам',
);

function change(
  id: string,
  date: string,
  text: string,
  series: ProductionChange['series'],
  visible: boolean,
  source: SourceRef,
  single: boolean,
  note?: string,
): ProductionChange {
  return {
    id,
    date,
    change: text,
    series,
    visible,
    source,
    fidelity: single ? 'reconstruction' : 'photo',
    singleSource: single,
    ...(note === undefined ? {} : { note }),
  };
}

export const productionChanges: readonly ProductionChange[] = [
  change(
    'prototype-1970',
    '1970-1971',
    'Опытные ЗиУ-9А и ЗиУ-682: малый овальный указатель маршрута, две пары фар, широкий молдинг под окнами, шестигранные арки',
    'prototype',
    true,
    ref('web', undefined, undefined, 'статья о ЗиУ-9 и страница каталога'),
    false,
    'Не 682Б; судьба машин неизвестна.',
  ),
  change(
    'series-start',
    '1972-08',
    'Начало серийного выпуска 682Б; во Владимире первая партия в сентябре',
    '682B-early',
    false,
    CATALOGUE,
    false,
    'Открытие линии в Чебоксарах 16.08.1972 названо в статье без источника.',
  ),
  change(
    'early-cars',
    '1972-1974',
    'Ранние машины: угловатые арки, пневмоэлементы с реактивными штангами, ниши фар с окантовкой, нестандартные бамперы, оранжевые отражатели на бортах',
    '682B-early',
    true,
    CATALOGUE,
    false,
  ),
  change(
    'motor-1973',
    '1973',
    'Двигатель ДК-207Г-3 заменён на ДК-210А-3',
    '682B',
    false,
    FORUM,
    false,
    'Совпадает с данными сайта opoccuu.com.',
  ),
  change(
    'reflectors-1973',
    '1973',
    'Оранжевые отражатели на бортах сняты; на задней лестнице появилась откидная площадка',
    '682B',
    true,
    FORUM,
    true,
  ),
  change(
    'arches-1973',
    '1973-осень',
    'Круглые колёсные арки (заводские номера с 23хх); обе формы строились параллельно до 1974 года',
    '682B',
    true,
    FORUM,
    true,
    'Статья в энциклопедии говорит «с 1974 года»: источники расходятся.',
  ),
  change(
    'speakers-1974',
    '1974-01',
    'Громкоговорители салона: схема 2-2-2 заменена схемой 2-1-1',
    '682B',
    true,
    FORUM,
    true,
    'Книга описывает четыре громкоговорителя.',
  ),
  change(
    'reflectors-1975',
    '1975-09',
    'Красные передние световозвращатели сняты',
    '682B',
    true,
    FORUM,
    true,
  ),
  change(
    'trial-1975',
    '1975',
    'Опытная партия 682Б2 не менее десяти машин: травмобезопасные сиденья, тонированные стёкла, автоматические штангоуловители, устройство контроля тока утечки, люминесцентные лампы, электропневматические двери',
    'trial',
    false,
    FORUM,
    false,
    'Не серийная; статья называет это проектом.',
  ),
  change(
    'end-1975',
    '1975-11',
    'Конец выпуска 682Б по форуму; по каталогу по годам постройки: 1972 - 228, 1973 - 752, 1974 - 594, 1975 - 756, 1976 - 69',
    '682B',
    false,
    CATALOGUE,
    false,
  ),
  change(
    'v-differences',
    '1975-11 - 1991-01',
    'Модификация 682В: листовые рессоры вместо пневмоэлементов спереди, 11 плафонов вместо 12, без задних отражателей, громкоговорители 2-0-0',
    'later',
    true,
    FORUM,
    true,
  ),
  change(
    'pole-catchers-1977',
    '1977',
    'Штангоуловители на машинах В (конец 1977 года)',
    'later',
    true,
    FORUM,
    true,
    'Книга 1977 года описывает их как штатные для 682Б: расхождение записано, в модели они есть.',
  ),
  change(
    'roof-hatch-1978',
    '1978-03',
    'Снят передний люк крыши',
    'later',
    true,
    FORUM,
    true,
    'Связан с вопросом о числе люков крыши.',
  ),
  change(
    'roof-steps-1978',
    '1978',
    'Складные задние ступени на крыше, изменено расположение тумблеров',
    'later',
    true,
    FORUM,
    true,
  ),
  change(
    'vent-windows-1979',
    '1979',
    'Чередующиеся форточки и новые рога штанг',
    'later',
    true,
    FORUM,
    true,
  ),
  change('platform-1984', '1984', 'Задняя площадка поднята', 'later', true, FORUM, true),
  change('lamps-1985', '1985', 'Новые лампы', 'later', true, FORUM, true),
];
