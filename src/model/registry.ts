// The parts the model can build, by the identifier of the catalogue record (plan, section 5.4).
// The stand, the scene and the tests take a part from here and never from its module.
import type { PartId } from '../data/index';
import { BUMPER_FRONT_ID, buildBumperFront } from './body/front/bumper';
import { buildHeadlamps, HEADLAMPS_ID } from './body/front/headlamps';
import { buildMarkerLamps, MARKER_LAMPS_ID } from './body/front/lamps';
import { buildFrontMask, FRONT_MASK_ID } from './body/front/mask';
import { buildMirrors, MIRRORS_ID } from './body/front/mirrors';
import { buildRouteIndicators, ROUTE_INDICATORS_ID } from './body/front/routeIndicator';
import { buildWindscreen, WINDSCREEN_ID } from './body/front/windscreen';
import { buildWipers } from './body/front/wipers';
import { BODY_SHELL_ID, buildBodyShell } from './body/shell';
import type { PartBuilder } from './core/builtPart';

export const partBuilders: Readonly<Record<PartId, PartBuilder>> = {
  [BODY_SHELL_ID]: buildBodyShell,
  [FRONT_MASK_ID]: buildFrontMask,
  [WINDSCREEN_ID]: buildWindscreen,
  [HEADLAMPS_ID]: buildHeadlamps,
  [MARKER_LAMPS_ID]: buildMarkerLamps,
  [ROUTE_INDICATORS_ID]: buildRouteIndicators,
  [BUMPER_FRONT_ID]: buildBumperFront,
  [MIRRORS_ID]: buildMirrors,
  'cab.wipers': buildWipers,
};
