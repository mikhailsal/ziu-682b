// Movable parts of the cab. The sources give no coordinates of the cab equipment: the places below are
// estimates from the plan and the photographs (open questions body-control-panel, cab-controller-handles,
// body-parking-brake-lever); the dial ranges and the wiper sweep come from the book.
import { frontWipers } from '../../body/wipers';
import { book, ref } from '../../params/refs';
import type { CatalogPart, JointUnit, Vec3Mm } from '../part';
import { joint, part, rad, v } from '../build';

const GUESS = 'Положение и ход оценены: координат оборудования кабины в источниках нет.';
const FIG = ref(
  'book',
  undefined,
  '10, 17, 21',
  'рисунки кабины: расположение по виду, не по размерам',
);

interface Mover {
  readonly id: string;
  readonly title: string;
  readonly designation?: string;
  readonly purpose: string;
  readonly specs?: readonly string[];
  readonly axis: Vec3Mm;
  readonly pivot: Vec3Mm;
  readonly range: readonly [number, number];
  readonly unit?: JointUnit;
  readonly name: string;
  readonly instances?: number;
  readonly note?: string;
}

const COLUMN: Vec3Mm = [0.906, -0.423, 0];
const turns = (v('cab.steering-turns') / 2) * 2 * Math.PI;
const steerZ = -v('layout.door-plane-z') + v('cab.steering-axis-offset');
const panelX = 7600;

const MOVERS: readonly Mover[] = [
  {
    id: 'cab.steering-wheel',
    title: 'Рулевое колесо',
    purpose:
      'Поворачивает управляемые колёса через рулевой механизм; от упора до упора около пяти оборотов.',
    specs: ['cab.steering-turns', 'cab.steering-axis-offset'],
    axis: COLUMN,
    pivot: [7750, 1050, steerZ],
    range: [-turns, turns],
    name: 'turn',
  },
  {
    id: 'cab.pedal-brake',
    title: 'Тормозная педаль',
    purpose: 'Левая ножная педаль: управляет электрическим и пневматическим торможением.',
    specs: ['cab.pedal-spacing'],
    axis: [0, 0, -1],
    pivot: [8000, 800, steerZ - 150],
    range: [0, rad(20)],
    name: 'press',
  },
  {
    id: 'cab.pedal-drive',
    title: 'Педаль хода',
    purpose: 'Правая ножная педаль: задаёт ход, групповой контроллер идёт по позициям.',
    specs: ['cab.pedal-spacing'],
    axis: [0, 0, -1],
    pivot: [8000, 800, steerZ + 150],
    range: [0, rad(20)],
    name: 'press',
  },
  {
    id: 'cab.controller-reverser',
    title: 'Рукоятка реверсора',
    designation: 'КВП-22Б',
    purpose: 'Выбирает направление движения: вперёд, нейтраль или назад.',
    axis: [0, 1, 0],
    pivot: [7650, 900, steerZ + 400],
    range: [-rad(30), rad(30)],
    name: 'handle',
  },
  {
    id: 'cab.parking-brake-lever',
    title: 'Рычаг стояночного тормоза',
    purpose: 'Ручной привод, удерживающий машину на стоянке; тянется на себя.',
    axis: [0, 0, 1],
    pivot: [7700, 850, steerZ - 450],
    range: [0, rad(50)],
    name: 'pull',
    note: 'Опознание рычага не подтверждено (открытый вопрос body-parking-brake-lever).',
  },
  {
    id: 'cab.wipers',
    title: 'Стеклоочистители',
    designation: 'СЛ-123 и СЛ-124',
    purpose: 'Щётки на ветровом стекле; размах около 90 градусов, две скорости.',
    specs: ['cab.wiper-sweep'],
    axis: [1, 0, 0],
    // Representative drive axis on the door side. Both exterior arms are parked at this stage.
    pivot: [8280, frontWipers.pivotY, frontWipers.pivotZ[0] + frontWipers.pivotSpacingMm / 2],
    range: [0, rad(v('cab.wiper-sweep'))],
    name: 'sweep',
    instances: 2,
  },
  {
    id: 'cab.gauge-md213',
    title: 'Манометр',
    designation: 'МД-213',
    purpose: 'Показывает давление воздуха в контуре; на панели два прибора.',
    specs: ['cab.gauge-sweep'],
    axis: [1, 0, 0],
    pivot: [panelX, 1250, steerZ - 450],
    range: [0, rad(v('cab.gauge-sweep'))],
    name: 'needle',
    instances: 2,
  },
  {
    id: 'cab.speedometer',
    title: 'Спидометр',
    designation: 'СП-120',
    purpose: 'Показывает скорость и суммарный пробег.',
    specs: ['cab.speedometer-counter'],
    axis: [1, 0, 0],
    pivot: [panelX, 1250, steerZ - 100],
    range: [0, rad(250)],
    name: 'needle',
    note: 'Угол шкалы принят по манометрам, в книге не назван.',
  },
  {
    id: 'cab.ammeter-500',
    title: 'Амперметр на 500 А',
    purpose: 'Показывает ток тягового двигателя в обе стороны.',
    axis: [1, 0, 0],
    pivot: [panelX, 1100, steerZ - 450],
    range: [-rad(60), rad(60)],
    name: 'needle',
  },
  {
    id: 'cab.ammeter-100',
    title: 'Амперметр на 100 А',
    purpose: 'Показывает ток батареи в обе стороны; назначение прибора не подтверждено.',
    axis: [1, 0, 0],
    pivot: [panelX, 1100, steerZ - 250],
    range: [-rad(60), rad(60)],
    name: 'needle',
    note: 'Назначение прибора открыто (вопрос cab-ammeter-assignment).',
  },
  {
    id: 'cab.voltmeter',
    title: 'Вольтметр',
    purpose: 'Показывает напряжение сети.',
    axis: [1, 0, 0],
    pivot: [panelX, 1100, steerZ - 50],
    range: [0, rad(120)],
    name: 'needle',
  },
  {
    id: 'cab.control-switches',
    title: 'Тумблеры панели управления',
    purpose: 'Клавиши включения вспомогательных цепей и дверей.',
    axis: [0, 0, 1],
    pivot: [panelX, 1000, steerZ + 300],
    range: [-rad(15), rad(15)],
    name: 'key',
    instances: 12,
    note: 'Число и расположение тумблеров открыты (вопрос body-control-panel).',
  },
];

function moverPart(m: Mover): CatalogPart {
  const documented = m.id === 'cab.wipers' || m.id === 'cab.gauge-md213';
  return part({
    id: m.id,
    title: m.title,
    ...(m.designation === undefined ? {} : { designation: m.designation }),
    system: 'cab',
    layer: 'cab',
    purpose: m.purpose,
    ...(m.specs === undefined ? {} : { specs: m.specs }),
    fidelity: 'reconstruction',
    fidelityNote: documented
      ? 'Размах по книге; положение в кабине оценено.'
      : 'Форма по рисункам и снимкам, положение и ход оценены; детали устройства в источниках не описаны.',
    sources:
      m.id === 'cab.wipers'
        ? [
            book(186),
            book(187, '152'),
            ref('photos', undefined, undefined, '1408715, 511640, 1503104'),
          ]
        : [documented ? book(179) : FIG],
    ...(m.instances === undefined ? {} : { instances: m.instances }),
    joints: [
      joint({
        id: `${m.id}/${m.name}`,
        kind: 'revolute',
        axis: m.axis,
        pivot: m.pivot,
        range: m.range,
        unit: m.unit ?? 'rad',
        fidelity: 'reconstruction',
        src: m.id === 'cab.wipers' ? book(187, '152') : FIG,
        note: m.note === undefined ? GUESS : `${GUESS} ${m.note}`,
      }),
    ],
  });
}

export const cabMovers: readonly CatalogPart[] = MOVERS.map(moverPart);
