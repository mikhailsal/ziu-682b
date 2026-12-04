// Fixed equipment of the cab and the sliding door of the partition (plan, section 7.3; task К.6).
// Only outer forms are described here; the inner structure of the apparatus comes with later milestones.
import { book, ref } from '../../params/refs';
import type { Joint } from '../part';
import { joint, part, v } from '../build';

const COURSE = ref(
  'course',
  undefined,
  undefined,
  'конспект курса водителей: подписи приборов и выключателей',
);
const FIG = ref('book', undefined, '10, 17, 21', 'рисунки кабины');

const slide: Joint = joint({
  id: 'cab.door/slide',
  kind: 'prismatic',
  axis: [0, 0, 1],
  range: [0, v('cab.door-travel') / 1000],
  unit: 'm',
  fidelity: 'reconstruction',
  src: book(
    21,
    undefined,
    'дверь в перегородке перемещается по направляющим на роликах (также с. 8)',
  ),
  note: 'Дверь уходит вправо за правую часть перегородки (вывод); ход оценён.',
});

export const cabEquipment = [
  part({
    id: 'cab.door',
    title: 'Сдвижная дверь кабины',
    system: 'cab',
    layer: 'cab',
    purpose:
      'Дверь в средней части перегородки: отделяет водителя от салона, уходит вбок по направляющим.',
    principle: [
      'Дверь висит на роликах и катится по направляющим перегородки.',
      'В закрытом положении её держит замок.',
    ],
    specs: ['cab.door-width', 'cab.door-travel', 'cab.partition-x'],
    fidelity: 'reconstruction',
    fidelityNote: 'Устройство по тексту книги; размеры двери и ход оценены, чертежа нет.',
    sources: [book(8), book(21), ref('book', 20, '10')],
    joints: [slide],
  }),
  part({
    id: 'cab.seat',
    title: 'Сиденье водителя',
    system: 'cab',
    layer: 'cab',
    purpose: 'Сиденье на высокой стойке с регулировкой по высоте, по длине и по наклону спинки.',
    fidelity: 'drawing',
    fidelityNote: 'Устройство регулировок по рис. 11; размеры не сняты.',
    sources: [book(20, '11')],
  }),
  part({
    id: 'cab.steering-column',
    title: 'Рулевая колонка',
    system: 'cab',
    layer: 'cab',
    purpose: 'Наклонная колонка, на которой сидит рулевое колесо; уходит к рулевому механизму.',
    fidelity: 'photo',
    fidelityNote: 'Наклон оценён по рисункам.',
    sources: [FIG],
  }),
  part({
    id: 'cab.instrument-panel',
    title: 'Панель приборов',
    system: 'cab',
    layer: 'cab',
    purpose:
      'Панель перед водителем с манометрами, спидометром, часами, амперметрами, вольтметром и сигнальными лампами.',
    fidelity: 'reconstruction',
    fidelityNote: 'Состав по книге, расположение приборов оценено по рисунку.',
    sources: [book(179), FIG],
  }),
  part({
    id: 'cab.clock',
    title: 'Часы',
    system: 'cab',
    layer: 'cab',
    purpose: 'Часы на панели приборов.',
    fidelity: 'reconstruction',
    fidelityNote: 'Тип и размер не названы.',
    sources: [FIG],
  }),
  part({
    id: 'cab.indicator-lamps',
    title: 'Сигнальные лампы',
    system: 'cab',
    layer: 'cab',
    purpose: 'Лампы на панели и блоках: напряжение в сети, штангоуловители, давление.',
    fidelity: 'reconstruction',
    fidelityNote:
      'Что сигнализирует каждая лампа, подтверждено не для всех (вопросы body-lamp-assignments, cab-panel-lamps-layout).',
    sources: [book(176), COURSE],
  }),
  part({
    id: 'cab.contactor-panel',
    title: 'Контакторная панель ТП-94В под кожухом',
    designation: 'ТП-94В',
    system: 'cab',
    layer: 'covers',
    purpose:
      'Панель контакторов и реле на передней стенке кабины, закрыта кожухом; на ней же контактор компрессора.',
    fidelity: 'reconstruction',
    fidelityNote: 'Только наружный кожух; расположение аппаратов за ним в вехе К не строится.',
    sources: [FIG],
    laterMods: 'Устройство контроля изоляции появилось у поздних машин; на 682Б его нет.',
  }),
  part({
    id: 'cab.apparatus-cover',
    title: 'Кожух аппаратов на левом борту кабины',
    system: 'cab',
    layer: 'covers',
    purpose:
      'Закрывает рамку с электрооборудованием кабины: выключатели, реле-регулятор, автоматический выключатель, предохранители.',
    fidelity: 'reconstruction',
    fidelityNote: 'Размер кожуха оценён; состав аппаратов под ним по книге.',
    sources: [book(15), FIG],
  }),
  part({
    id: 'cab.pole-catcher-switch',
    title: 'Блок управления штангоуловителями',
    system: 'cab',
    layer: 'cab',
    purpose: 'Выключатель штангоуловителей и лампы их состояния на левой стенке кабины.',
    fidelity: 'reconstruction',
    fidelityNote: 'Состав по книге, место на стенке по рисунку.',
    sources: [book(168), COURSE],
  }),
  part({
    id: 'cab.heater',
    title: 'Печь кабины',
    system: 'cab',
    layer: 'cab',
    purpose:
      'Электрическая печь с вентилятором: греет кабину и обдувает ветровые стёкла тёплым воздухом.',
    fidelity: 'reconstruction',
    fidelityNote: 'Мощность не названа, место оценено.',
    sources: [book(188)],
  }),
  part({
    id: 'cab.microphone',
    title: 'Микрофон громкоговорящего устройства',
    system: 'cab',
    layer: 'cab',
    purpose: 'Микрофон, через который водитель объявляет остановки.',
    fidelity: 'photo',
    fidelityNote: 'Форма оценена по снимкам, место по рисунку.',
    sources: [book(159), FIG],
  }),
  part({
    id: 'cab.rear-view-mirror',
    title: 'Зеркало заднего вида в салон',
    system: 'cab',
    layer: 'cab',
    purpose: 'Внутреннее зеркало на средней стойке ветровых окон, смотрит в салон.',
    fidelity: 'photo',
    fidelityNote: 'Размер оценён по снимкам.',
    sources: [book(21)],
  }),
];
