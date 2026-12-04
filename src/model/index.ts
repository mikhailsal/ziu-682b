export { BODY_SHELL_ID, buildBodyShell, buildReferenceShell } from './body/shell';
export {
  bend,
  drawnOutline,
  extent,
  maxFaceAngle,
  openEdges,
  outlineDeviation,
  partTriangles,
  pointsToOutline,
  section,
  sectionCurve,
} from './checks/form';
export type { Deviation, DrawnOutline, FaceAngle, OutlineDeviation, Tri } from './checks/form';
export { ReferenceSurface } from './checks/reference';
export { MATERIALS, QUALITY_LEVELS } from './core/builtPart';
export type {
  BuiltPart,
  MaterialId,
  MovablePart,
  PartBuilder,
  PartGeometry,
  QualityLevel,
} from './core/builtPart';
export type { Pt } from './core/curve';
export type { Vec3 } from './core/meshBuilder';
export { partBuilders } from './registry';
