export {
  DRAWING_VIEW_IDS,
  drawingScaleChecks,
  drawingViews,
  viewAxisToMm,
  viewAxisToPx,
} from './body/drawingViews';
export type {
  DrawingScaleCheck,
  DrawingView,
  DrawingViewId,
  FrameAxis,
  ViewAxis,
} from './body/drawingViews';
export {
  DIGITIZING_TOLERANCE_MM,
  formCurve,
  formCurves,
  viewOutlines,
  withPhotoSkirt,
} from './body/formCurves';
export type { FormCurve, FormCurveId, FormPoint, ViewOutline } from './body/formCurves';
export { frontMarks, frontOutline, frontOutlines } from './body/frontFeatures';
export type { FrontOutline, FrontOutlineId } from './body/frontFeatures';
export { frontEnd, NICHE_FORMS } from './body/frontModel';
export type { NicheForm } from './body/frontModel';
export { frontWipers } from './body/wipers';
export {
  FORM_SHEET_IDS,
  formSheet,
  formSheets,
  ONE_SAMPLE_NOTE,
  REBUILT_4409_NOTE,
} from './body/formSamples';
export type { FormSample, FormSheet, FormSheetId } from './body/formSamples';
export { FRONT_BOOK_FIGURES, FRONT_SHEET_IDS, frontSheet, frontSheets } from './body/frontSamples';
export type { FrontCamera, FrontSheet, FrontSheetId } from './body/frontSamples';
export {
  REFERENCE_TOLERANCE_MM,
  SAGITTA_SECTIONS,
  SHELL_CREASES,
  SHELL_SURFACES,
  shellForm,
  SMOOTHNESS_LIMIT_DEG,
} from './body/formModel';
export type { FormQuality, ShellEnd, ShellSurfaceId } from './body/formModel';
export { closedMilestone, milestoneIndex, milestoneNotAfter, milestones } from './core/milestones';
export type { Milestone, MilestoneId } from './core/milestones';
export {
  calibrated,
  derived,
  FIDELITY_LABEL,
  FIDELITY_ORDER,
  fidelityAtLeast,
  fromSource,
  weakestFidelity,
} from './core/quantity';
export type { Fidelity, Param, ParamId, Quantity, QuantityKind } from './core/quantity';
export { formatSourceRef, sources } from './core/sources';
export type { Source, SourceId, SourceRef } from './core/sources';
export { mmToM, UNITS } from './core/units';
export type { Unit } from './core/units';
export { openQuestions } from './openQuestions';
export type { OpenQuestion, OpenQuestionLinks, OpenQuestionStatus } from './openQuestions';
export { LAYERS, SYSTEMS } from './parts/part';
export type {
  CatalogPart,
  Joint,
  JointId,
  JointKind,
  JointUnit,
  LayerId,
  Mat4,
  PartId,
  SystemId,
  Vec3Mm,
} from './parts/part';
export { aliases } from './aliases';
export { inventory, INTERNAL_CAPABILITIES } from './inventory';
export type { Capability, InventoryItem, InventoryUnit } from './inventory';
export { laterMods } from './laterMods';
export type { LaterMod } from './laterMods';
export { expectedHatchMilestone, hatchMilestones, lookActions } from './lookActions';
export type { HatchMilestone, JointPose, LookAction } from './lookActions';
export { lookManifest } from './lookManifest';
export type { AcceptanceStage, StageManifest } from './lookManifest';
export { dimensions, param, paramList, params, pressureKinds } from './params';
export type { Dimension, DimensionSubject, PressureKind } from './params';
export {
  catalog,
  catalogById,
  catalogJoints,
  DOOR_IDS,
  floorHatches,
  jointById,
  leaderTurn,
  leafPairs,
  ROOF_HATCH_KEYS,
  roofHatchId,
  sideHatches,
} from './parts';
export type { DoorId, HatchRecord, LeafPair, OwnedJoint } from './parts';
export { plannedNodes } from './plannedNodes';
export type { PlannedNode } from './plannedNodes';
export { productionChanges } from './productionChanges';
export type { ProductionChange } from './productionChanges';
export { runDataChecks } from './checks';
export type { Problem } from './checks';
export { questionLinks } from './questionLinks';
