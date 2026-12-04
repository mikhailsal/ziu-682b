// The probe run: the table of combinations from small fixtures, then the numbers of the full scene.
// Order matters: the context loss of the composite case goes last, after the scene was measured.
import { WebGLRenderer } from 'three';
import { RenderPipeline } from '../render/pipeline';
import { comparePicking } from './compare';
import type { PickComparison } from './compare';
import { sectionRows } from './fixturesCut';
import { shadowRow, translucentRow } from './fixturesLayers';
import { mergedRow, separateRow } from './fixturesMerged';
import { dashedRow } from './fixturesOutline';
import { pickRows } from './fixturesPick';
import { compositeRows } from './fixtureComposite';
import { capabilities, countViews, frameTimes, memoryNumbers, restoreAll } from './measure';
import type { FrameTimes, MemoryNumbers, ViewCount } from './measure';
import { buildProbeScene } from './scene';
import { rowFrom } from './table';
import type { Row } from './table';

export interface ProbeOptions {
  /** 1 is the full scene of about 1.2 million triangles; the end-to-end test uses a small scale. */
  scale: number;
  frames: number;
  pickPoints: number;
  width: number;
  height: number;
}

export interface ProbeReport {
  options: ProbeOptions;
  rows: Row[];
  capabilities: Record<string, boolean | string>;
  triangles: number;
  layerBatches: number;
  detailObjects: number;
  outsideObjects: number;
  views: ViewCount[];
  frame: FrameTimes;
  memory: MemoryNumbers;
  pick: PickComparison;
  userAgent: string;
}

export const DEFAULT_OPTIONS: ProbeOptions = {
  scale: 1,
  frames: 20,
  pickPoints: 400,
  width: 1280,
  height: 720,
};

/** The share of points with a hit where both methods name the same part, and the share left unexplained. */
function comparisonRows(pick: PickComparison): Row[] {
  const share = (count: number): number => (pick.hits === 0 ? 0 : count / pick.hits);
  const unexplained = pick.disagree - pick.edge - pick.fineResolved;
  const check = (
    name: string,
    expected: string,
    got: string,
    ok: boolean,
  ): Row['checks'][number] => ({
    name,
    x: -1,
    y: -1,
    expected,
    got,
    ok: pick.hits > 0 && ok,
  });
  return [
    rowFrom(
      'pick-compare',
      'Выбор узла: луч по BVH и один пиксель прохода 256x144 называют один узел',
      [
        check(
          `${String(pick.points)} случайных точек экрана`,
          'совпадение не меньше 97 % среди точек с попаданием',
          `${String(pick.agree)} из ${String(pick.hits)} (${(share(pick.agree) * 100).toFixed(1)} %)`,
          share(pick.agree) >= 0.97,
        ),
      ],
    ),
    rowFrom(
      'pick-compare-explained',
      'Расхождения выбора объясняются границей пикселя или тонкой деталью',
      [
        check(
          'ответ луча есть среди 3x3 пикселей прохода или его даёт проход 1024x576',
          'не больше 3 % необъяснённых',
          `${String(unexplained)} необъяснённых из ${String(pick.hits)} (${(share(unexplained) * 100).toFixed(1)} %)`,
          share(unexplained) <= 0.03,
        ),
      ],
    ),
  ];
}

function fixtureRows(renderer: WebGLRenderer): Row[] {
  return [
    ...sectionRows(renderer),
    translucentRow(renderer),
    shadowRow(renderer),
    mergedRow(renderer),
    separateRow(renderer),
    ...pickRows(renderer),
    dashedRow(renderer),
  ];
}

/** Counts per view, frame times, the picking comparison and the memory estimate of the full scene. */
function measureScene(renderer: WebGLRenderer, options: ProbeOptions) {
  const probe = buildProbeScene(options.scale);
  const pipeline = new RenderPipeline(renderer, probe.scene, options.width, options.height);
  probe.camera.aspect = options.width / options.height;
  probe.camera.updateProjectionMatrix();
  const views = countViews(pipeline, probe);
  restoreAll(probe);
  const frame = frameTimes(renderer, pipeline, probe, options.frames);
  restoreAll(probe);
  pipeline.render(probe.camera, null, { shadows: true });
  const pick = comparePicking(renderer, pipeline, probe, options.pickPoints);
  const shadow = probe.sun.shadow.mapSize.x;
  const memory = memoryNumbers(pipeline, probe, pick.bvhBytes, shadow);
  const report = { probe, views, frame, pick, memory };
  pipeline.dispose();
  return report;
}

export async function runProbe(
  canvas: HTMLCanvasElement,
  options: ProbeOptions = DEFAULT_OPTIONS,
): Promise<ProbeReport> {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    stencil: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(options.width, options.height, false);
  const first = fixtureRows(renderer);
  const { probe, views, frame, pick, memory } = measureScene(renderer, options);
  const composite = await compositeRows(renderer);
  const rows = [...first, ...comparisonRows(pick), ...composite];
  const result: ProbeReport = {
    options,
    rows,
    capabilities: capabilities(renderer),
    triangles: probe.triangles,
    layerBatches: probe.layers.length,
    detailObjects: probe.units.reduce((sum, unit) => sum + unit.details, 0),
    outsideObjects: probe.outside.children.length,
    views,
    frame,
    memory,
    pick,
    userAgent: navigator.userAgent,
  };
  renderer.dispose();
  return result;
}
