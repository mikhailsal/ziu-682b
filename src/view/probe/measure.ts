// Numbers of the probe: draw calls per view and unit representation, passes, frame time, memory.
// Everything here is measured on the machine that runs the page; on a software renderer the frame
// time says nothing about a real graphics card (the report labels it so).
import { Matrix4, Vector3 } from 'three';
import type { PerspectiveCamera, WebGLRenderer } from 'three';
import { boxShape } from './geometry';
import { buildMemoryReport, HIGH_LIMIT_BYTES, MOBILE_LIMIT_BYTES } from '../render/memory';
import type { MemoryReport } from '../render/memory';
import { geometryBytes } from '../render/memory';
import type { FrameStats, RenderPipeline } from '../render/pipeline';
import { SectionCut } from '../render/section';
import type { ProbeScene } from './scene';

export type ViewName = 'outside' | 'under-floor' | 'cab';
export type UnitMode = 'all separate' | 'all merged' | 'one separate';

interface View {
  name: ViewName;
  eye: Vector3;
  target: Vector3;
  /** Layers drawn in this view. */
  layers: readonly string[];
  zones: readonly string[];
}

const VIEWS: readonly View[] = [
  {
    name: 'outside',
    eye: new Vector3(14, 6, 16),
    target: new Vector3(0, 1.5, 0),
    layers: ['frame', 'sheets', 'chassis', 'interior', 'trim', 'skin', 'glazing'],
    zones: ['under', 'cab', 'roof', 'salon'],
  },
  {
    name: 'under-floor',
    eye: new Vector3(-9, 0.15, 3.2),
    target: new Vector3(0, 0.6, 0),
    layers: ['frame', 'sheets', 'chassis'],
    zones: ['under'],
  },
  {
    name: 'cab',
    eye: new Vector3(2.5, 1.7, 0),
    target: new Vector3(6, 1.7, 0),
    layers: ['frame', 'sheets', 'interior', 'skin', 'glazing'],
    zones: ['cab'],
  },
];

export interface ViewCount {
  view: ViewName;
  mode: UnitMode;
  /** Draw calls of the colour passes without the shadow maps. */
  sceneCalls: number;
  /** Extra draw calls of the shadow maps. */
  shadowCalls: number;
  sceneTriangles: number;
  calls: number;
  triangles: number;
  passes: number;
  stats: FrameStats;
}

export function pointCamera(camera: PerspectiveCamera, view: View): void {
  camera.position.copy(view.eye);
  camera.lookAt(view.target);
  camera.updateMatrixWorld();
}

function arrange(probe: ProbeScene, view: View, mode: UnitMode): void {
  for (const layer of probe.layers) layer.batch.mesh.visible = view.layers.includes(layer.name);
  probe.units.forEach((unit, index) => {
    const here = view.zones.includes(unit.zone);
    unit.separate.visible = false;
    unit.merged.mesh.visible = false;
    if (!here) return;
    const separate = mode === 'all separate' || (mode === 'one separate' && index === 0);
    if (separate) unit.separate.visible = true;
    else unit.merged.mesh.visible = true;
  });
}

/** The draw calls of every view for the three representations of unit details. */
export function countViews(pipeline: RenderPipeline, probe: ProbeScene): ViewCount[] {
  pipeline.translucent = probe.layers.flatMap((layer) =>
    layer.translucent === null ? [] : [layer.translucent],
  );
  const results: ViewCount[] = [];
  const modes: UnitMode[] = ['all separate', 'all merged', 'one separate'];
  for (const view of VIEWS) {
    pointCamera(probe.camera, view);
    for (const mode of modes) {
      arrange(probe, view, mode);
      const plain = pipeline.render(probe.camera, null);
      const stats = pipeline.render(probe.camera, null, { shadows: true });
      results.push({
        view: view.name,
        mode,
        sceneCalls: plain.sceneCalls,
        shadowCalls: stats.sceneCalls - plain.sceneCalls,
        sceneTriangles: plain.sceneTriangles,
        calls: stats.calls,
        triangles: stats.triangles,
        passes: stats.passes.length,
        stats,
      });
    }
  }
  return results;
}

/** Back to everything visible, the outside view and every unit separate. */
export function restoreAll(probe: ProbeScene): void {
  const [outside] = VIEWS;
  if (outside !== undefined) {
    pointCamera(probe.camera, outside);
    arrange(probe, outside, 'all separate');
  }
}

export interface FrameTimes {
  frames: number;
  medianMs: number;
  p95Ms: number;
  passes: number;
  calls: number;
  triangles: number;
}

/** The worst case in one frame: section, three translucent layers, a selected part, moving parts, shadows. */
export function frameTimes(
  renderer: WebGLRenderer,
  pipeline: RenderPipeline,
  probe: ProbeScene,
  frames: number,
): FrameTimes {
  restoreAll(probe);
  probe.units.forEach((unit, index) => {
    unit.separate.visible = index < 3;
    unit.merged.mesh.visible = index >= 3;
  });
  const section = new SectionCut(0xff00ff);
  section.setPlane(new Vector3(0, 0, -1), 0.4);
  pipeline.section = section;
  pipeline.translucent = probe.layers.flatMap((layer) =>
    layer.translucent === null ? [] : [layer.translucent],
  );
  const first = probe.units[0]?.separate.children[0];
  if (first !== undefined) {
    const place = new Matrix4().makeTranslation(
      first.position.x,
      first.position.y,
      first.position.z,
    );
    pipeline.outline.setSelection([{ geometry: boxShape(0.2, 0.2, 0.2), world: () => place }]);
  }
  const gl = renderer.getContext();
  const times: number[] = [];
  let last: FrameStats | null = null;
  for (let i = 0; i < frames; i += 1) {
    probe.animate(i * 0.05);
    const started = performance.now();
    last = pipeline.render(probe.camera, null, { shadows: true });
    gl.finish();
    times.push(performance.now() - started);
  }
  pipeline.section = null;
  pipeline.outline.setSelection([]);
  const sorted = [...times].sort((a, b) => a - b);
  return {
    frames,
    medianMs: sorted[Math.floor(sorted.length * 0.5)] ?? 0,
    p95Ms: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0,
    passes: last?.passes.length ?? 0,
    calls: last?.calls ?? 0,
    triangles: last?.triangles ?? 0,
  };
}

export interface MemoryNumbers {
  mobile: MemoryReport;
  /** Same sum with the BVH of the ray method left out (the identifier method needs none). */
  withoutBvh: MemoryReport;
  detailsSeparateBytes: number;
  detailsMergedBytes: number;
  batchBufferBytes: number;
  uniqueLayerBytes: number;
  limits: { mobile: number; high: number };
}

/**
 * Memory in bytes. The probe reuses 12 to 16 shapes per layer, a real vehicle has unique parts, so
 * the geometry estimate uses the bytes of every part as if unique (`uniqueLayerBytes`); the
 * buffers actually allocated by the probe's batches are given for comparison.
 */
export function memoryNumbers(
  pipeline: RenderPipeline,
  probe: ProbeScene,
  bvhBytes: number,
  shadowSize: number,
): MemoryNumbers {
  const uniqueLayerBytes = probe.layers.reduce((sum, layer) => sum + layer.uniqueBytes, 0);
  const batchBufferBytes = probe.layers.reduce((sum, layer) => sum + layer.batch.memoryBytes(), 0);
  let separate = 0;
  let merged = 0;
  for (const unit of probe.units) {
    for (const geometry of unit.geometries) separate += geometryBytes(geometry);
    merged += geometryBytes(unit.merged.mesh.geometry);
  }
  const textures = probe.layers.reduce(
    (sum, layer) => sum + (layer.batch.memoryBytes() - geometryBytes(layer.batch.mesh.geometry)),
    0,
  );
  const { targets, shadowMaps } = pipeline.targetSpecs(shadowSize, 1);
  // geometry: unique parts, plus the details as separate meshes and as the merged copy (both are held)
  const parts = {
    geometry: uniqueLayerBytes + separate + merged,
    batchTextures: textures,
    targets,
    shadowMaps,
  };
  return {
    mobile: buildMemoryReport({ ...parts, bvh: bvhBytes }, MOBILE_LIMIT_BYTES),
    withoutBvh: buildMemoryReport(parts, MOBILE_LIMIT_BYTES),
    detailsSeparateBytes: separate,
    detailsMergedBytes: merged,
    batchBufferBytes,
    uniqueLayerBytes,
    limits: { mobile: MOBILE_LIMIT_BYTES, high: HIGH_LIMIT_BYTES },
  };
}

/** Which of the optional extensions the browser gave; without multi-draw a batch costs a call per part. */
export function capabilities(renderer: WebGLRenderer): Record<string, boolean | string> {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    multiDraw: renderer.extensions.has('WEBGL_multi_draw'),
    floatTextures: renderer.extensions.has('EXT_color_buffer_float'),
    maxTextureSize: String(gl.getParameter(gl.MAX_TEXTURE_SIZE)),
    renderer:
      info === null ? 'скрыт браузером' : String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)),
  };
}
