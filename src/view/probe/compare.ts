// The two ways to answer a click, side by side on the full scene: a ray through three-mesh-bvh and
// one pixel of the identifier pass (256x144). Both are asked at the same random points.
import { Raycaster, Vector2 } from 'three';
import { Mesh } from 'three';
import type { WebGLRenderer } from 'three';
import { buildBvh, rayPick } from '../render/bvhPick';
import { IdPass } from '../render/idPass';
import type { RayTarget } from '../render/bvhPick';
import type { RenderPipeline } from '../render/pipeline';
import { seeded } from './units';
import type { ProbeScene } from './scene';

export interface PickComparison {
  points: number;
  /** Points where at least one method found a part; agreement is counted among these. */
  hits: number;
  agree: number;
  /** Points where the two methods named different parts. */
  disagree: number;
  /** Of those, points where the part of the ray is among the ids of the 3x3 pixels around: thin parts and edges. */
  edge: number;
  /** Disagreements the finer 1024x576 pass settles in favour of the ray: thin parts the coarse pass misses. */
  fineResolved: number;
  bvhBuildMs: number;
  bvhBytes: number;
  rayMedianMs: number;
  rayP95Ms: number;
  /** The identifier pass with its read-back of 256x144 pixels. */
  idPassMs: number;
  idLookupUs: number;
  /** The first disagreements: where, what the ray named, what the identifier pass named. */
  examples: string[];
}

/** The layer or unit a part id belongs to, for the examples of disagreement. */
function ownerOf(probe: ProbeScene, id: number): string {
  if (id === 0) return 'ничего';
  for (const layer of probe.layers) {
    if (id >= layer.batch.firstId && id < layer.batch.firstId + layer.batch.count) {
      return `${layer.name}#${String(id)}`;
    }
  }
  const unit = probe.units.find((u) => id >= u.firstId && id < u.firstId + u.details);
  return unit === undefined ? `?${String(id)}` : `деталь узла «${unit.name}»`;
}

const median = (values: number[], q: number): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;
};

/** Targets: every batch (the translucent ones let the click through) and every unit detail mesh. */
export function rayTargets(probe: ProbeScene): { targets: RayTarget[]; bytes: number; ms: number } {
  const started = performance.now();
  let bytes = 0;
  const targets: RayTarget[] = [];
  for (const layer of probe.layers) {
    bytes += buildBvh(layer.batch.mesh);
    targets.push({
      object: layer.batch.mesh,
      ghost: layer.translucent !== null,
      partOf: (hit) => (hit.batchId === undefined ? undefined : layer.batch.idOf(hit.batchId)),
    });
  }
  for (const unit of probe.units) {
    for (const child of unit.separate.children) {
      if (!(child instanceof Mesh)) continue;
      const mesh = child;
      bytes += buildBvh(mesh);
      const id: unknown = mesh.userData.pickBase;
      targets.push({
        object: mesh,
        ghost: false,
        partOf: () => (typeof id === 'number' ? id : undefined),
      });
    }
  }
  return { targets, bytes, ms: performance.now() - started };
}

/** Asks both methods at `count` points of the screen; the pipeline must have drawn the scene. */
export function comparePicking(
  renderer: WebGLRenderer,
  pipeline: RenderPipeline,
  probe: ProbeScene,
  count: number,
): PickComparison {
  const { targets, bytes, ms } = rayTargets(probe);
  probe.scene.updateMatrixWorld(true);
  // the first pass compiles the shader; the time reported is the second, warm one
  pipeline.ids.render(renderer, probe.scene, probe.camera, pipeline.section?.plane ?? null);
  const passStart = performance.now();
  pipeline.ids.render(renderer, probe.scene, probe.camera, pipeline.section?.plane ?? null);
  const idPassMs = performance.now() - passStart;
  const random = seeded(99);
  const raycaster = new Raycaster();
  const rayTimes: number[] = [];
  let hits = 0;
  let agree = 0;
  let edge = 0;
  let fineResolved = 0;
  const fine = new IdPass(1024, 576);
  fine.render(renderer, probe.scene, probe.camera, pipeline.section?.plane ?? null);
  const examples: string[] = [];
  const lookupStart = performance.now();
  const ndcs = Array.from({ length: count }, () => new Vector2(random() * 2 - 1, random() * 2 - 1));
  const ids = ndcs.map((ndc) => pipeline.ids.idAt(ndc.x, ndc.y));
  const lookups = performance.now() - lookupStart;
  ndcs.forEach((ndc, i) => {
    const started = performance.now();
    const hit = rayPick(raycaster, ndc, probe.camera, targets, pipeline.section?.plane ?? null);
    rayTimes.push(performance.now() - started);
    const ray = hit?.partId ?? 0;
    const id = ids[i] ?? 0;
    if (ray !== 0 || id !== 0) hits += 1;
    if ((ray !== 0 || id !== 0) && ray === id) agree += 1;
    else if (ray !== 0 || id !== 0) {
      const near = pipeline.ids.idsNear(ndc.x, ndc.y, 1).includes(ray);
      if (near) edge += 1;
      else if (fine.idAt(ndc.x, ndc.y) === ray) fineResolved += 1;
      if (examples.length >= 6) return;
      examples.push(
        `(${ndc.x.toFixed(3)}, ${ndc.y.toFixed(3)}): луч ${ownerOf(probe, ray)}, проход ${ownerOf(probe, id)}`,
      );
    }
  });
  fine.dispose();
  return {
    points: count,
    hits,
    agree,
    disagree: hits - agree,
    edge,
    fineResolved,
    bvhBuildMs: ms,
    bvhBytes: bytes,
    rayMedianMs: median(rayTimes, 0.5),
    rayP95Ms: median(rayTimes, 0.95),
    idPassMs,
    idLookupUs: (lookups / Math.max(1, count)) * 1000,
    examples,
  };
}
