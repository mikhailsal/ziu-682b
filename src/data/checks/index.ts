// All data checks of plan section 12.2 run on the real data. Each check is a pure function of its input.
import { aliases } from '../aliases';
import { closedMilestone } from '../core/milestones';
import { inventory } from '../inventory';
import { laterMods } from '../laterMods';
import { expectedHatchMilestone, hatchMilestones, lookActions } from '../lookActions';
import { lookManifest } from '../lookManifest';
import { openQuestions } from '../openQuestions';
import { paramEntries, paramFiles, paramList, pressureKinds } from '../params';
import { catalog, catalogById, catalogFiles, jointById } from '../parts';
import { plannedNodes } from '../plannedNodes';
import { productionChanges } from '../productionChanges';
import { checkCatalog, checkJoints, type CatalogInput } from './catalog';
import {
  checkAliases,
  checkInventory,
  checkLaterMods,
  checkOpenQuestions,
  checkProductionChanges,
} from './content';
import { checkHatchMilestones, checkLookActions, checkManifest, type LookInput } from './look';
import {
  checkDerivedChains,
  checkDimensions,
  checkParamClass,
  checkParamIds,
  checkParamOrigin,
  checkPressureKinds,
  type ParamInput,
} from './params';
import type { Problem } from './problem';

export type { Problem } from './problem';
export { problem, codesOf } from './problem';
export * from './catalog';
export * from './content';
export * from './look';
export * from './params';

const paramMap = new Map(paramList.map((item) => [item.id, item]));

export function realParamInput(): ParamInput {
  return {
    entries: paramEntries,
    files: paramFiles,
    questionParams: new Set(openQuestions.flatMap((item) => item.links?.params ?? [])),
    pressureKinds,
  };
}

export function realCatalogInput(): CatalogInput {
  return { catalog, files: catalogFiles, paramIds: new Set(paramList.map((item) => item.id)) };
}

export function realLookInput(): LookInput {
  return {
    actions: lookActions,
    hatches: hatchMilestones,
    catalogById,
    jointById,
    viewBindings: [],
    expectedMilestone: expectedHatchMilestone,
  };
}

function paramProblems(): Problem[] {
  const input = realParamInput();
  return [
    ...checkParamIds(input),
    ...checkParamClass(input),
    ...checkParamOrigin(input),
    ...checkDerivedChains(input),
    ...checkPressureKinds(input),
    ...checkDimensions(input),
  ];
}

function contentProblems(): Problem[] {
  const known = new Set<string>([...paramMap.keys(), ...catalogById.keys()]);
  return [
    ...checkInventory({
      inventory,
      closed: closedMilestone,
      catalogIds: new Set(catalogById.keys()),
      manifest: lookManifest,
      existing: new Set(),
      plannedNodes,
    }),
    ...checkLaterMods({
      laterMods,
      catalog,
      unitIds: new Set(inventory.units.map((unit) => unit.id)),
      plannedNodes,
    }),
    ...checkProductionChanges(productionChanges),
    ...checkOpenQuestions({ questions: openQuestions, params: paramMap, parts: catalogById }),
    ...checkAliases(aliases, known),
  ];
}

/** Every check on the real data; an empty list means the data are consistent. */
export function runDataChecks(): Problem[] {
  const look = realLookInput();
  return [
    ...paramProblems(),
    ...checkCatalog(realCatalogInput()),
    ...checkJoints(realCatalogInput()),
    ...checkLookActions(look),
    ...checkHatchMilestones(look),
    ...checkManifest(look, lookManifest),
    ...contentProblems(),
  ];
}
