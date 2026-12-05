// The mandatory inventory (plan, ENG 24): 18 units with inner structure, 18 lessons, 8 scenarios,
// 6 schematics, the experiments of the panel «Что попробовать» and the inspection actions, each with
// the milestone of its appearance. A unit has its own milestone for each capability: a door is seen
// from К and moves from 4; a floor hatch is seen from К and opens in the milestone of the unit under it.
// The order of milestones is `milestones.json`; they are compared only through `core/milestones.ts`.
import type { MilestoneId } from './core/milestones';
import { hatchMilestones, lookActions } from './lookActions';

export type Capability =
  'form' | 'movingParts' | 'lookAction' | 'section' | 'exploded' | 'animation';

/** The capabilities every unit with inner structure must have. */
export const INTERNAL_CAPABILITIES: readonly Capability[] = ['section', 'exploded', 'animation'];

export interface InventoryUnit {
  readonly id: string;
  readonly title: string;
  readonly capabilities: Readonly<Partial<Record<Capability, MilestoneId>>>;
  /** For a unit whose outer form stands from К: the catalogue record that shows it. */
  readonly catalogPart?: string;
}

export interface InventoryItem {
  readonly id: string;
  readonly title: string;
  readonly since: MilestoneId;
  /** Units the item works with. */
  readonly units?: readonly string[];
}

function unit(
  id: string,
  title: string,
  form: MilestoneId,
  inner: MilestoneId,
  extra: Partial<Record<Capability, MilestoneId>> = {},
  catalogPart?: string,
): InventoryUnit {
  return {
    id,
    title,
    capabilities: { form, section: inner, exploded: inner, animation: inner, ...extra },
    ...(catalogPart === undefined ? {} : { catalogPart }),
  };
}

export const inventoryUnits: readonly InventoryUnit[] = [
  unit('pneumo.compressor', 'Компрессор ЭК-4В', '1', '1'),
  unit('traction.motor', 'Тяговый двигатель ДК-210А-3', '3', '3'),
  unit('traction.group-controller', 'Групповой контроллер ЭКГ-20Б-1', '3', '3'),
  unit('brakes.wheel-mechanism', 'Тормозной механизм колеса', '3', '3'),
  unit('brakes.valve', 'Тормозной кран', '3', '3'),
  unit('pneumo.pressure-regulator', 'Регулятор давления АК-11Б', '1', '1'),
  unit('pneumo.safety-valve', 'Предохранительный клапан', '1', '1'),
  unit('pneumo.check-valve', 'Обратный клапан компрессора', '1', '1'),
  unit(
    'doors.drive',
    'Привод двери',
    'К',
    '4',
    { movingParts: '4', lookAction: 'К' },
    'saloon.door-drive-casings',
  ),
  unit('transmission.drive-axle', 'Ведущий мост', 'К', '3', {}, 'chassis.rear-axle'),
  unit(
    'collector.pantograph',
    'Токоприёмник с головкой',
    'К',
    '2',
    { movingParts: 'К' },
    'roof.pole-right',
  ),
  unit('collector.pole-catcher', 'Штангоуловитель', 'К', '2', {}, 'roof.pole-catchers'),
  unit('aux.motor-generator', 'Мотор-генератор', '2', '2'),
  unit('suspension.air-spring', 'Пневмоэлемент подвески', '4', '4'),
  unit('suspension.level-regulator', 'Регулятор уровня ЛАЗ-699А', '4', '4'),
  unit('steering.gear', 'Рулевой механизм с гидроусилителем', '5', '5'),
  unit('heating.saloon-heater', 'Печь салона с заслонкой', '5', '5'),
  unit('hv.circuit-breaker', 'Автоматический выключатель АВ-8А-1', '2', '2'),
];

function item(
  id: string,
  title: string,
  since: MilestoneId,
  units: readonly string[] = [],
): InventoryItem {
  return { id, title, since, ...(units.length === 0 ? {} : { units }) };
}

export const inventoryLessons: readonly InventoryItem[] = [
  item('lesson.1', 'Откуда берётся ток', '2', ['collector.pantograph']),
  item('lesson.2', 'Штангоуловитель', '2', ['collector.pole-catcher']),
  item('lesson.3', 'Мотор-генератор и сеть 24 В', '2', ['aux.motor-generator']),
  item('lesson.4', 'Компрессор', '1', ['pneumo.compressor']),
  item('lesson.5', 'Регулятор давления и предохранительный клапан', '1', [
    'pneumo.pressure-regulator',
    'pneumo.safety-valve',
  ]),
  item('lesson.6', 'Путь воздуха', '4'),
  item('lesson.7', 'Тормозной кран, тормозной механизм, стояночный тормоз', '3', [
    'brakes.valve',
    'brakes.wheel-mechanism',
  ]),
  item('lesson.8', 'Пневмоподвеска', '4', ['suspension.air-spring', 'suspension.level-regulator']),
  item('lesson.9', 'Тяговый двигатель', '3', ['traction.motor']),
  item('lesson.10', 'Пуск', '3', ['traction.group-controller']),
  item('lesson.11', 'Ходовые позиции и ослабление поля', '3'),
  item('lesson.12', 'Реостатное торможение и переход на пневматический тормоз', '3', [
    'brakes.valve',
  ]),
  item('lesson.13', 'Трансмиссия', '3', ['transmission.drive-axle']),
  item('lesson.14', 'Двери', '4', ['doors.drive']),
  item('lesson.15', 'Защита', '2', ['hv.circuit-breaker']),
  item('lesson.16', 'Рулевое управление с гидроусилителем', '5', ['steering.gear']),
  item('lesson.17', 'Отопление и вентиляция', '5', ['heating.saloon-heater']),
  item('lesson.18', 'Кузов: несущий каркас и размещение оборудования', '4'),
];

export const inventoryScenarios: readonly InventoryItem[] = [
  item('scenario.A', 'Подготовка к выезду', '2'),
  item('scenario.B', 'Трогание и разгон', '3'),
  item('scenario.C', 'Служебное торможение', '4'),
  item('scenario.D', 'Сход штанги на ходу', '3'),
  item('scenario.E', 'Подъём и перегрузка', '3'),
  item('scenario.F', 'Утечка воздуха', '4'),
  item('scenario.G', 'Отказ мотор-генератора', '5'),
  item('scenario.H', 'Свободная езда', '5'),
];

export const inventorySchematics: readonly InventoryItem[] = [
  item('schematic.1', 'Силовая цепь тягового двигателя', '3'),
  item('schematic.2', 'Цепи управления (функциональная)', '3'),
  item('schematic.3', 'Вспомогательные цепи 550 В', '2'),
  item('schematic.4', 'Сеть 24 В и 12 В', '2'),
  item('schematic.5', 'Пневматическая схема', '1'),
  item('schematic.6', 'Карта взаимосвязей систем', '5'),
];

export const inventoryExperiments: readonly InventoryItem[] = [
  item('experiment.open-front-door', 'Откройте переднюю дверь', '4', ['doors.drive']),
  item('experiment.press-brake-pedal', 'Нажмите тормозную педаль', '3', ['brakes.valve']),
  item('experiment.lower-pole', 'Опустите штангу: что останется работать от батареи', '2', [
    'collector.pantograph',
  ]),
  item('experiment.release-air', 'Выпустите воздух и дождитесь компрессора', '1', [
    'pneumo.compressor',
  ]),
];

/** Inspection actions: those of К and the hatches that get an action in the milestone of the unit under. */
export const inventoryLookActions: readonly InventoryItem[] = [
  ...lookActions.map((action) => item(action.id, action.part, action.since)),
  ...hatchMilestones.map((hatch) => item(`look.${hatch.part}`, hatch.part, hatch.opens)),
];

export const inventory = {
  units: inventoryUnits,
  lessons: inventoryLessons,
  scenarios: inventoryScenarios,
  schematics: inventorySchematics,
  experiments: inventoryExperiments,
  lookActions: inventoryLookActions,
} as const;
