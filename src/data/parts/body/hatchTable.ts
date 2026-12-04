// Side and floor hatches of the body (extract 01, section 3.2). The book names the hatches of the floor
// by the legend of figure 6 and says nothing about the side ones except that there are hatches for the
// batteries and the tool box; the correspondence hatch-unit is an inference, the places are estimates
// from figures 1 and 6 (open questions body-axle-hatches, body-hatch-17-heater, photo-open-compartments).
// A hatch is built closed in milestone К and gets its inspection action in the milestone `opens`.
import type { MilestoneId } from '../../core/milestones';

export interface HatchRecord {
  readonly key: string;
  readonly title: string;
  /** Position of the centre along X and Z of the project frame, millimetres. */
  readonly x: number;
  readonly z: number;
  readonly length: number;
  readonly width: number;
  /** Nodes under the hatch (identifiers of `plannedNodes.ts`). */
  readonly under: readonly string[];
  /** The milestone in which the hatch gets its inspection action. */
  readonly opens: MilestoneId;
}

export const floorHatches: readonly HatchRecord[] = [
  {
    key: '3',
    title: 'Люк над задним мостом',
    x: 0,
    z: 0,
    length: 800,
    width: 600,
    under: ['transmission.drive-axle'],
    opens: '3',
  },
  {
    key: '6-left',
    title: 'Лючок подвески, левый',
    x: -650,
    z: -800,
    length: 300,
    width: 250,
    under: ['suspension.rear-mounts'],
    opens: '4',
  },
  {
    key: '6-right',
    title: 'Лючок подвески, правый',
    x: -650,
    z: 800,
    length: 300,
    width: 250,
    under: ['suspension.rear-mounts'],
    opens: '4',
  },
  {
    key: '7-rear',
    title: 'Лючок над компрессором, задний',
    x: 2300,
    z: -800,
    length: 300,
    width: 250,
    under: ['pneumo.compressor'],
    opens: '1',
  },
  {
    key: '7-front',
    title: 'Лючок над компрессором, передний',
    x: 2900,
    z: -800,
    length: 300,
    width: 250,
    under: ['pneumo.compressor'],
    opens: '1',
  },
  {
    key: '8',
    title: 'Люк над тяговым двигателем',
    x: 2050,
    z: 0,
    length: 1500,
    width: 800,
    under: ['traction.motor'],
    opens: '3',
  },
  {
    key: '9',
    title: 'Люк над компрессором',
    x: 3600,
    z: -800,
    length: 400,
    width: 300,
    under: ['pneumo.compressor'],
    opens: '1',
  },
  {
    key: '12',
    title: 'Люк над передним мостом',
    x: 6025,
    z: 0,
    length: 700,
    width: 600,
    under: ['chassis.front-axle-full', 'steering.linkage'],
    opens: '3',
  },
  {
    key: '17',
    title: 'Люк над печью салона',
    x: 6900,
    z: 700,
    length: 500,
    width: 400,
    under: ['heating.saloon-heater'],
    opens: '5',
  },
];

/** Right-board hatches, from the rear: the places are read from figure 1 with a large error. */
export const sideHatches: readonly HatchRecord[] = [
  {
    key: '1',
    title: 'Бортовой люк за задним колесом',
    x: -1300,
    z: 1250,
    length: 700,
    width: 350,
    under: ['lv.battery-box'],
    opens: '2',
  },
  {
    key: '2',
    title: 'Бортовой люк между задним колесом и средней дверью, задний',
    x: 1100,
    z: 1250,
    length: 700,
    width: 350,
    under: ['pneumo.receivers'],
    opens: '1',
  },
  {
    key: '3',
    title: 'Бортовой люк между задним колесом и средней дверью, передний',
    x: 1800,
    z: 1250,
    length: 700,
    width: 350,
    under: ['traction.resistor-ys42'],
    opens: '3',
  },
  {
    key: '4',
    title: 'Бортовой люк у переднего колеса',
    x: 4700,
    z: 1250,
    length: 700,
    width: 350,
    under: [],
    opens: '5',
  },
];
