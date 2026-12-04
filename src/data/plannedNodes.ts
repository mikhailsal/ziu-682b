// Nodes of later milestones that stand under the hatches of the body. The catalogue of milestone К does
// not hold them yet; a hatch names them here, and the check of look actions compares the milestone of
// the hatch action with the milestone in which the node under it is built (plan, ENG 80).
import type { MilestoneId } from './core/milestones';

export interface PlannedNode {
  readonly title: string;
  /** The earliest milestone after К in which the node is built or gets its inner structure. */
  readonly milestone: MilestoneId;
}

export const plannedNodes: Readonly<Record<string, PlannedNode>> = {
  'pneumo.compressor': { title: 'Компрессор ЭК-4В с двигателем ДК-408В', milestone: '1' },
  'pneumo.receivers': { title: 'Главный резервуар и резервуар подвески', milestone: '1' },
  'lv.battery-box': { title: 'Ящик аккумуляторных батарей 9НКЛБ-70', milestone: '2' },
  'traction.motor': { title: 'Тяговый двигатель ДК-210А-3', milestone: '3' },
  'traction.resistor-ys42': { title: 'Ящик резисторов ЯС-42', milestone: '3' },
  'transmission.drive-axle': { title: 'Ведущий мост с карданной передачей', milestone: '3' },
  'chassis.front-axle-full': { title: 'Передний мост в полном виде', milestone: '3' },
  'suspension.rear-mounts': { title: 'Кронштейны задней подвески', milestone: '4' },
  'steering.linkage': { title: 'Рулевые тяги переднего моста', milestone: '5' },
  'heating.saloon-heater': { title: 'Печь салона', milestone: '5' },
  'brakes.parking-drive': { title: 'Привод стояночного тормоза', milestone: '3' },
  'pneumo.water-separator': { title: 'Влагомаслоотделитель', milestone: '1' },
  'traction.resistor-box-kf51g': { title: 'Ящик пускотормозных резисторов КФ-51Г', milestone: '3' },
};
