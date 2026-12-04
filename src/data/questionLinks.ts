// Links of open questions to the parameters and catalogue records they touch (plan, section 12.2:
// an open question names its parameters and nodes, and their class is at most «реконструкция»).
// The files of questions hold free text; this table adds identifiers the checks can follow.
import type { ParamId } from './core/quantity';
import type { PartId } from './parts/part';

export interface QuestionLinks {
  readonly params?: readonly ParamId[];
  readonly parts?: readonly PartId[];
}

export const questionLinks: Readonly<Record<string, QuestionLinks>> = {
  'body-plan-width-2362': { params: ['body.width-plan-inner'] },
  'body-mirror-width-2760': { params: ['body.width-mirrors'] },
  'body-front-height-2857': { params: ['body.height-front'] },
  'body-roof-height-2984': { params: ['body.height-roof-pedestal'], parts: ['roof.pedestal'] },
  'body-bumper-clearances': {
    params: ['body.clearance-front-bumper', 'body.clearance-rear-bumper'],
  },
  'body-lower-edge-heights': {
    params: [
      'body.edge-front',
      'body.edge-rear-step',
      'body.edge-side',
      'body.edge-side-hatches',
      'body.rear-bumper-offset',
      'body.rear-sill',
    ],
  },
  'body-door-heights': { params: ['door.middle-leaf-height', 'door.front-leaf-height'] },
  'body-window-height-2008': { params: ['saloon.window-top-from-floor'] },
  'body-window-count-right': { params: ['saloon.windows-right-large'] },
  'body-window-count-left': { params: ['saloon.windows-left'] },
  'body-roof-ladder': { params: ['roof.ladder-pipe-wall'] },
  'body-door-positions': {
    params: [
      'door.rear-start-from-contour',
      'door.rear-end-from-contour',
      'door.middle-start-from-contour',
      'door.middle-end-from-contour',
      'door.front-start-from-contour',
      'door.front-end-from-contour',
    ],
  },
  'body-middle-steps': {
    params: ['door.middle-step-lower', 'door.middle-step-upper', 'saloon.floor-height'],
  },
  'body-seat-height': { params: ['saloon.seat-height-housing'] },
  'body-cabin-partition': {
    params: ['cab.steering-axis-offset', 'cab.partition-oblique', 'cab.partition-x'],
    parts: ['saloon.cab-partition'],
  },
  'body-parking-brake-lever': { parts: ['cab.parking-brake-lever'] },
  'body-control-panel': { parts: ['cab.control-switches'] },
  'photo-open-doors': { parts: ['doors.front', 'doors.middle', 'doors.rear'] },
  'photo-open-compartments': {
    parts: ['body.side-hatch-1', 'body.side-hatch-2', 'body.side-hatch-3', 'body.side-hatch-4'],
  },
  'photo-roof-equipment': { parts: ['roof.pedestal', 'roof.pole-catchers'] },
  'cab-ammeter-assignment': { parts: ['cab.ammeter-100'] },
  'chassis-linkage-dimensions': { params: ['cab.pedal-spacing'] },
  'k2-roof-hatch-count': {
    params: ['roof.hatch-count', 'roof.hatch-cab-from-front'],
    parts: ['roof.hatch-cab'],
  },
  'k2-seat-layout': { parts: ['saloon.seats'] },
  'k2-side-hatches': {
    parts: ['body.side-hatch-1', 'body.side-hatch-2', 'body.side-hatch-3', 'body.side-hatch-4'],
  },
  'k2-floor-hatch-places': {
    parts: ['body.floor-hatch-3', 'body.floor-hatch-8', 'body.floor-hatch-12'],
  },
  'k2-door-kinematics': {
    params: ['door.leaf-open-angle'],
    parts: ['doors.front', 'doors.middle', 'doors.rear'],
  },
  'k2-cab-layout': {
    params: ['cab.partition-x'],
    parts: ['cab.steering-wheel', 'cab.instrument-panel'],
  },
  'k2-pole-geometry': { parts: ['roof.pole-left', 'roof.pole-right'] },
};
