// The parts the model can build, by the identifier of the catalogue record (plan, section 5.4).
// The stand, the scene and the tests take a part from here and never from its module.
import type { PartId } from '../data/index';
import { BODY_SHELL_ID, buildBodyShell } from './body/shell';
import type { PartBuilder } from './core/builtPart';

export const partBuilders: Readonly<Record<PartId, PartBuilder>> = {
  [BODY_SHELL_ID]: buildBodyShell,
};
