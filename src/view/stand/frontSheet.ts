// A comparison sheet of the stage «отделка лобовой части» (plan, section 7.6): the parts of the
// stage on the accepted shell in the finished look, next to the drawing with the outlines of the
// parts laid over it, or next to sample photographs taken from the same side.
import { Box3, Vector3, type Camera, type WebGLRenderer } from 'three';
import {
  DIGITIZING_TOLERANCE_MM,
  drawingViews,
  FRONT_BOOK_FIGURES,
  frontSheet,
  type FrontCamera,
  type FrontSheet,
  type FrontSheetId,
} from '../../data/index';
import { frontOutlineChecks, type BuiltPart } from '../../model/index';
import { eyeCamera, orbitBasis, orthoCamera, perspectiveCamera, PRESETS } from './cameras';
import { element } from './dom';
import type { StandOptions } from './options';
import { loadSample, MISSING_SAMPLE, sampleLabel, type LoadedSample } from './samples';
import {
  drawingFrame,
  figure,
  formatM,
  heightNote,
  PHOTO_PANEL,
  sampleFigures,
  type Figure,
} from './sheet';
import { featureLines, featureRows, paintFeatureOverlay } from './sheetFeatures';
import { linearMm } from './sheetNumbers';
import { cropPanel, messagePanel, paintModel, scenePanel } from './sheetPaint';
import { countLine, countPart, STAGE_TITLES, stageSubject, sumCounts } from './stage';
import { buildStandScene, type StandScene, type StandSubject } from './standScene';
import { makeStandRenderer } from './viewer';

/** Pixels of the sheet per pixel of the drawing: the front end is a small part of the drawing. */
const DRAWING_SCALE = 2.4;
const DEG = Math.PI / 180;

interface Content {
  readonly figures: Figure[];
  readonly numbers: string[];
}

function drawingContent(
  renderer: WebGLRenderer,
  stand: StandScene,
  parts: readonly BuiltPart[],
  sheet: FrontSheet,
  options: StandOptions,
  drawing: LoadedSample,
): Content {
  const view = sheet.view ?? 'front';
  const crop = sheet.crop ?? drawingViews[view].crop;
  const k = DRAWING_SCALE;
  const image = drawing.found ? drawing.image : null;
  const paper = cropPanel(view, k, image, crop);
  const model = scenePanel(paper.width, paper.height);
  const camera = orthoCamera(orbitBasis(PRESETS[view]), drawingFrame(view, crop));
  paintModel(renderer, stand, camera, model);
  const byId = new Map(parts.map((part) => [part.id, part]));
  const build = (id: string): BuiltPart => {
    const part = byId.get(id);
    if (part === undefined) throw new Error(`the stage has no part ${id}`);
    return part;
  };
  const checks = frontOutlineChecks(build, options.quality).filter(
    (check) => check.outline.view === view,
  );
  const rows = featureRows(checks);
  const overlay = cropPanel(view, k, image, crop);
  paintFeatureOverlay(overlay, { view, k, crop, rows });
  const frame = drawingViews[view];
  const mmPerPx = Math.abs(linearMm(frame.horizontal, 1) - linearMm(frame.horizontal, 0)) / k;
  const drawingLine = sampleLabel(drawing);
  return {
    figures: [
      {
        canvas: model,
        caption: [
          'Модель: ортогональная проекция в масштабе чертежа, окончательные материалы и свет',
          `${mmPerPx.toFixed(2).replace('.', ',')} мм на пиксель листа`,
          ...heightNote(view, k),
        ],
      },
      {
        canvas: drawing.found ? paper : messagePanel(paper.width, paper.height, MISSING_SAMPLE),
        caption: [`Чертёж [Ч], ${frame.title.toLowerCase()}`, drawingLine],
      },
      {
        canvas: overlay,
        caption: [
          'Наложение: очертания узлов модели красные, точки первой оцифровки синие;',
          'номера — места наибольшего отклонения каждого очертания, как в числах листа',
        ],
      },
    ],
    numbers: [
      ...featureLines(view, rows),
      `Допуск оцифровки ${String(DIGITIZING_TOLERANCE_MM)} мм. Чертёж: ${drawingLine}.`,
    ],
  };
}

function cameraOf(spec: FrontCamera, bounds: Box3, aspect: number): Camera {
  if (spec.kind === 'eye') {
    return eyeCamera(bounds, (90 - spec.offAxisDeg) * DEG, aspect, spec.distanceM / 10);
  }
  const [x0, y0, z0, x1, y1, z1] = spec.boxMm;
  const box = new Box3(
    new Vector3(x0, y0, z0).divideScalar(1000),
    new Vector3(x1, y1, z1).divideScalar(1000),
  );
  const basis = orbitBasis({
    azimuth: (90 - spec.offAxisDeg) * DEG,
    elevation: spec.elevationDeg * DEG,
  });
  return perspectiveCamera(box, basis, aspect);
}

function cameraLine(spec: FrontCamera): string {
  const side = spec.offAxisDeg < 0 ? 'к левому борту' : 'к правому борту';
  const off = `${String(Math.abs(spec.offAxisDeg))}° от продольной оси ${side}`;
  return spec.kind === 'eye'
    ? `перспектива с высоты глаз 1,65 м, ${formatM(spec.distanceM)} м от угла кузова, ${off}`
    : `перспектива крупно, ${off}, ${String(spec.elevationDeg)}° над горизонтом`;
}

async function photoContent(
  renderer: WebGLRenderer,
  stand: StandScene,
  sheet: FrontSheet,
  base: string,
): Promise<Content> {
  const spec = sheet.camera ?? { kind: 'eye', offAxisDeg: 37, distanceM: 6.5 };
  const model = scenePanel(PHOTO_PANEL.width, PHOTO_PANEL.height);
  paintModel(renderer, stand, cameraOf(spec, stand.bounds, model.width / model.height), model);
  const samples = await sampleFigures(sheet.samples, base);
  return {
    figures: [
      { canvas: model, caption: [`Модель: ${cameraLine(spec)}`, FRONT_BOOK_FIGURES] },
      ...samples.figures,
    ],
    numbers: samples.numbers,
  };
}

function countLines(subject: StandSubject): string[] {
  const counts = subject.parts.map((part) => countPart(part, 'final'));
  return [`Счёт узлов стадии: ${countLine(sumCounts(counts, 'all'))}.`];
}

async function fill(root: HTMLElement, options: StandOptions, id: FrontSheetId): Promise<void> {
  const sheet = frontSheet(id);
  const subject = stageSubject('front', options.quality, options.niche);
  // The usual reading is not named, so the sheets of the stage as it stands read as they did.
  const reading = options.niche === 'tray' ? ' · ниша: лоток (стало)' : '';
  const main = element('main', `sheet sheet-${sheet.kind} sheet-${id}`);
  const header = element('header', 'sheet-header');
  header.append(
    element('h1', undefined, `${STAGE_TITLES.front}: ${sheet.title}`),
    element(
      'p',
      'sheet-meta',
      `Коммит ${options.commit} · качество ${options.quality} · узлы стадии на новой лобовой части${reading}`,
    ),
  );
  main.append(header);
  root.append(main);
  const renderer = makeStandRenderer(document.createElement('canvas'));
  let stand: StandScene | undefined;
  try {
    stand = buildStandScene(subject, { lines: false, look: 'final' }, renderer);
    const content =
      sheet.kind === 'drawing'
        ? drawingContent(
            renderer,
            stand,
            subject.parts,
            sheet,
            options,
            await loadSample(options.samples, drawingViews[sheet.view ?? 'front'].image),
          )
        : await photoContent(renderer, stand, sheet, options.samples);
    const panels = element('div', 'sheet-panels');
    panels.append(...content.figures.map(figure));
    const numbers = element('section', 'sheet-numbers');
    numbers.setAttribute('aria-label', 'Числа листа');
    for (const line of [...content.numbers, ...countLines(subject)])
      numbers.append(element('p', undefined, line));
    main.append(panels, numbers);
  } finally {
    stand?.dispose();
    renderer.dispose();
  }
}

/** Assembles the sheet; body[data-ready] turns true when every panel is painted and the fonts are in. */
export function mountFrontSheet(
  root: HTMLElement,
  options: StandOptions,
  id: FrontSheetId,
): () => void {
  fill(root, options, id)
    .then(() => document.fonts.ready)
    .then(() => {
      document.body.dataset.ready = 'true';
    })
    .catch((error: unknown) => {
      root.append(element('p', 'stand-warning', `Лист не собран: ${String(error)}`));
      document.body.dataset.ready = 'error';
    });
  return () => undefined;
}
