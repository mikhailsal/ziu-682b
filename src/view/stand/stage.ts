// What the stand shows (plan, sections 7.5 and 7.6): one part, or the parts of an acceptance stage
// on the accepted shell, and the count of each part: triangles, draw calls by pass, geometry bytes.
import { catalogById, lookManifest } from '../../data/index';
import {
  BODY_SHELL_ID,
  buildBodyShell,
  partBuilders,
  type BuiltPart,
  type PartGeometry,
  type QualityLevel,
} from '../../model/index';
import { isTranslucent, type Look } from '../look/materials';
import { geometryBytes } from '../render/memory';
import type { StandStage } from './options';
import type { StandSubject } from './standScene';

/** The surfaces of the shell that the parts of a stage stand in for. */
const REPLACED: Readonly<Record<StandStage, readonly string[]>> = {
  front: ['front', 'front-sill'],
};

export const STAGE_TITLES: Readonly<Record<StandStage, string>> = {
  front: 'Отделка лобовой части',
};

export function titleOf(id: string): string {
  return catalogById.get(id)?.title ?? id;
}

function build(id: string, quality: QualityLevel): BuiltPart {
  const builder = partBuilders[id];
  if (builder === undefined) throw new Error(`no builder for ${id}`);
  return builder(quality);
}

/** The look a part is shown in when the address names none: the shell is judged by its form. */
export function defaultLook(part: string | null): Look {
  return part === BODY_SHELL_ID ? 'form' : 'final';
}

export function partSubject(id: string, quality: QualityLevel): StandSubject {
  return { parts: [build(id, quality)] };
}

/** The parts the manifest names for a stage, and the shell without what they replace. */
export function stageSubject(stage: StandStage, quality: QualityLevel): StandSubject {
  const ids = lookManifest.find((item) => item.stage === stage)?.parts ?? [];
  const shell = buildBodyShell(quality);
  const kept: PartGeometry[] = [];
  for (const piece of shell.fixed) {
    if (REPLACED[stage].includes(piece.surface ?? '')) piece.geometry.dispose();
    else kept.push(piece);
  }
  return {
    parts: ids.map((id) => build(id, quality)),
    backdrop: { ...shell, fixed: kept },
  };
}

export interface PartCount {
  readonly id: string;
  readonly triangles: number;
  /** Draw calls of the scene: every mesh of the part once (plan, section 7.5). */
  readonly sceneCalls: number;
  /** Draw calls the part adds to the shadow pass: its opaque meshes. */
  readonly shadowCalls: number;
  /** Bytes of the vertex and index buffers. */
  readonly geometryBytes: number;
}

export function countPart(part: BuiltPart, look: Look): PartCount {
  const all = [...part.fixed, ...(part.movable ?? []).flatMap((movable) => movable.geometry)];
  let triangles = 0;
  let bytes = 0;
  let shadowCalls = 0;
  for (const piece of all) {
    const index = piece.geometry.getIndex();
    const count = index?.count ?? piece.geometry.getAttribute('position').count;
    triangles += count / 3;
    bytes += geometryBytes(piece.geometry);
    if (look === 'final' && !isTranslucent(piece.material, look)) shadowCalls += 1;
  }
  return {
    id: part.id,
    triangles,
    sceneCalls: all.length,
    shadowCalls,
    geometryBytes: bytes,
  };
}

export function sumCounts(counts: readonly PartCount[], id: string): PartCount {
  const sum = (pick: (count: PartCount) => number): number =>
    counts.reduce((total, count) => total + pick(count), 0);
  return {
    id,
    triangles: sum((count) => count.triangles),
    sceneCalls: sum((count) => count.sceneCalls),
    shadowCalls: sum((count) => count.shadowCalls),
    geometryBytes: sum((count) => count.geometryBytes),
  };
}

const spaced = (value: number): string =>
  String(Math.round(value)).replace(/\B(?=(\d{3})+$)/gu, ' ');

/** The count as the stand writes it. */
export function countLine(count: PartCount): string {
  const kb = (count.geometryBytes / 1024).toFixed(0);
  return `${spaced(count.triangles)} треугольников · вызовов отрисовки: цвет ${String(count.sceneCalls)}, тени ${String(count.shadowCalls)} · геометрия ${spaced(Number(kb))} КБ`;
}
