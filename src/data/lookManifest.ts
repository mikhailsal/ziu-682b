// The list of visible nodes of milestone К by acceptance stage (plan, ENG 74). It is written out by
// hand from the lists of features of the stages, before modelling, and is not derived from the model:
// a node named here without an object in the model, or a joint without a movable part, fails the check
// of task К.9. The identifiers are those of the catalogue.
import type { JointId, PartId } from './parts/part';

export type AcceptanceStage = 'form' | 'front' | 'saloon' | 'cab' | 'exterior' | 'whole';

export interface StageManifest {
  readonly stage: AcceptanceStage;
  readonly title: string;
  readonly parts: readonly PartId[];
  readonly joints: readonly JointId[];
}

const DOOR_JOINTS = [
  'doors.rear/rear-drive',
  'doors.rear/rear-follow',
  'doors.rear/front-drive',
  'doors.rear/front-follow',
  'doors.middle/rear-drive',
  'doors.middle/rear-follow',
  'doors.middle/front-drive',
  'doors.middle/front-follow',
  'doors.front/rear-drive',
  'doors.front/rear-follow',
];
const ROOF_HATCHES = ['cab', '1', '2', '3', '4'].map((key) => `roof.hatch-${key}`);
const SIDE_HATCHES = ['1', '2', '3', '4'].map((key) => `body.side-hatch-${key}`);
const FLOOR_HATCHES = ['3', '6-left', '6-right', '7-rear', '7-front', '8', '9', '12', '17'].map(
  (key) => `body.floor-hatch-${key}`,
);
const lids = (ids: readonly string[]): string[] => ids.map((id) => `${id}/lid`);

const FRONT = [
  'body.front-mask',
  'body.windscreen',
  'body.headlamps',
  'body.marker-lamps',
  'body.route-indicators',
  'body.bumper-front',
  'body.mirrors',
  // Parked exterior. Its drive and movement belong to the cab stage.
  'cab.wipers',
];
const SALOON = [
  'body.floor',
  'body.step-front',
  'body.step-middle',
  'body.step-rear',
  'saloon.seats',
  'saloon.handrails',
  'saloon.door-partitions',
  'saloon.cab-partition',
  'cab.door',
  'saloon.ticket-machines',
  'saloon.validators',
  'saloon.door-drive-casings',
  'saloon.ceiling-lamps',
  'saloon.loudspeakers',
  'saloon.wheel-housings',
  'saloon.heating-duct',
  'saloon.lining',
  ...FLOOR_HATCHES,
];
const CAB = [
  'cab.door',
  'cab.seat',
  'cab.steering-wheel',
  'cab.steering-column',
  'cab.pedal-brake',
  'cab.pedal-drive',
  'cab.controller-reverser',
  'cab.parking-brake-lever',
  'cab.instrument-panel',
  'cab.gauge-md213',
  'cab.speedometer',
  'cab.clock',
  'cab.ammeter-500',
  'cab.ammeter-100',
  'cab.voltmeter',
  'cab.indicator-lamps',
  'cab.control-switches',
  'cab.contactor-panel',
  'cab.apparatus-cover',
  'cab.pole-catcher-switch',
  'cab.heater',
  'cab.wipers',
  'cab.microphone',
  'cab.rear-view-mirror',
];
const CAB_JOINTS = [
  'cab.door/slide',
  'cab.steering-wheel/turn',
  'cab.pedal-brake/press',
  'cab.pedal-drive/press',
  'cab.controller-reverser/handle',
  'cab.parking-brake-lever/pull',
  'cab.wipers/sweep',
  'cab.gauge-md213/needle',
  'cab.speedometer/needle',
  'cab.ammeter-500/needle',
  'cab.ammeter-100/needle',
  'cab.voltmeter/needle',
  'cab.control-switches/key',
];
const EXTERIOR = [
  'body.base',
  'body.side-frame',
  'body.roof-frame',
  'body.skin',
  'body.front-mask',
  'body.rear-panel',
  'body.side-glazing',
  'body.windscreen',
  'body.vent-windows',
  'body.bumper-front',
  'body.bumper-rear',
  'body.mirrors',
  'body.wheel-arches',
  'body.headlamps',
  'body.marker-lamps',
  'body.reflectors',
  'body.route-indicators',
  'body.rear-ladder',
  'roof.walkway',
  'doors.rear',
  'doors.middle',
  'doors.front',
  ...ROOF_HATCHES,
  ...SIDE_HATCHES,
  'roof.pole-left',
  'roof.pole-right',
  'roof.pedestal',
  'roof.pole-catchers',
  'roof.rope-guard',
  'roof.hv-cables',
  'chassis.rear-axle',
  'chassis.front-axle',
  'chassis.wheels',
];
const EXTERIOR_JOINTS = [
  ...DOOR_JOINTS,
  ...lids(ROOF_HATCHES),
  ...lids(SIDE_HATCHES),
  'roof.pole-left/yaw',
  'roof.pole-left/pitch',
  'roof.pole-right/yaw',
  'roof.pole-right/pitch',
];

const unique = (ids: readonly string[]): string[] => [...new Set(ids)];

export const lookManifest: readonly StageManifest[] = [
  { stage: 'form', title: 'Форма кузова', parts: ['body.shell'], joints: [] },
  { stage: 'front', title: 'Отделка лобовой части', parts: FRONT, joints: [] },
  {
    stage: 'saloon',
    title: 'Салон',
    parts: unique(SALOON),
    joints: ['cab.door/slide', ...lids(FLOOR_HATCHES)],
  },
  { stage: 'cab', title: 'Кабина', parts: unique(CAB), joints: CAB_JOINTS },
  { stage: 'exterior', title: 'Наружный кузов', parts: unique(EXTERIOR), joints: EXTERIOR_JOINTS },
  {
    stage: 'whole',
    title: 'Вся модель',
    parts: unique(['body.shell', ...FRONT, ...SALOON, ...CAB, ...EXTERIOR]),
    joints: unique([...CAB_JOINTS, ...lids(FLOOR_HATCHES), ...EXTERIOR_JOINTS]),
  },
];
