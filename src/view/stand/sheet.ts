// A comparison sheet of the stage «форма кузова» (plan, section 7.6): for a view of the drawing the
// model at the drawing's scale, the crop of the drawing and their overlay with the deviation numbers;
// for the left side, the roof and the three-quarter views the model next to sample photographs.
import type { WebGLRenderer } from 'three';
import {
  drawingViews,
  formSheet,
  ONE_SAMPLE_NOTE,
  type DrawingViewId,
  type FormSheet,
  type FormSheetId,
  type ViewAxis,
} from '../../data/index';
import {
  buildBodyShell,
  drawnOutline,
  partTriangles,
  type BuiltPart,
  type Pt,
} from '../../model/index';
import {
  PRESETS,
  EYE,
  eyeCamera,
  fitFrame,
  orbitBasis,
  orthoCamera,
  perspectiveCamera,
  type Frame,
} from './cameras';
import { element } from './dom';
import type { StandOptions } from './options';
import { loadSample, MISSING_SAMPLE, sampleLabel, type LoadedSample } from './samples';
import { modelOutline, numberLines, sheetNumbers } from './sheetNumbers';
import { paintOverlay } from './sheetOverlay';
import { cropPanel, messagePanel, paintModel, photoPanel, scenePanel } from './sheetPaint';
import { buildStandScene } from './standScene';
import { formPlanHeight, makeStandRenderer } from './viewer';

/** Pixels of the sheet per pixel of the drawing, per view: the narrow end views are enlarged. */
const DRAWING_SCALE: Readonly<Record<DrawingViewId, number>> = {
  'side-right': 1,
  front: 1.5,
  rear: 1.5,
  plan: 1,
};
const PHOTO_PANEL = { width: 940, height: 600 } as const;

interface Figure {
  readonly canvas: HTMLCanvasElement;
  readonly caption: readonly string[];
}

function figure({ canvas, caption }: Figure): HTMLElement {
  const node = element('figure', 'sheet-panel');
  const text = element('figcaption');
  for (const line of caption) text.append(element('span', undefined, line));
  node.append(canvas, text);
  return node;
}

/** Millimetres along an axis of a view through its outer anchors: the linear scale of the render. */
function linearMm(axis: ViewAxis, px: number): number {
  const first = axis.anchors[0];
  const last = axis.anchors[axis.anchors.length - 1];
  if (first === undefined || last === undefined) throw new Error('a view axis without anchors');
  return first[1] + ((px - first[0]) * (last[1] - first[1])) / (last[0] - first[0]);
}

/** The camera frame that shows exactly the crop of the view: the model at the drawing's scale. */
function drawingFrame(view: DrawingViewId): Frame {
  const frame = drawingViews[view];
  const basis = orbitBasis(PRESETS[view]);
  const [left, top, right, bottom] = frame.crop;
  const axis = { x: 'x', y: 'y', z: 'z' } as const;
  const sign = (vector: { x: number; y: number; z: number }, name: 'x' | 'y' | 'z'): number =>
    Math.round(vector[axis[name]]);
  const h = sign(basis.right, frame.horizontal.axis) / 1000;
  const v = sign(basis.up, frame.vertical.axis) / 1000;
  return {
    left: h * linearMm(frame.horizontal, left),
    right: h * linearMm(frame.horizontal, right),
    top: v * linearMm(frame.vertical, top),
    bottom: v * linearMm(frame.vertical, bottom),
  };
}

/** The digitized curves of a view as separate lines, with their mirror image where the view has one. */
function drawnLines(view: DrawingViewId): Pt[][] {
  const drawn = drawnOutline(view);
  const lines = drawn.curves.map((curve) => [...curve.points]);
  const own = lines.reduce((sum, line) => sum + line.length, 0);
  if (drawn.points.length <= own) return lines;
  const mirror = ([a, b]: Pt): Pt => (view === 'plan' ? [a, -b] : [-a, b]);
  return [...lines, ...lines.map((line) => line.map(mirror))];
}

function drawingFigures(
  renderer: WebGLRenderer,
  part: BuiltPart,
  view: DrawingViewId,
  drawing: LoadedSample,
): { figures: Figure[]; numbers: string[] } {
  const k = DRAWING_SCALE[view];
  const image = drawing.found ? drawing.image : null;
  const crop = cropPanel(view, k, image);
  const model = scenePanel(crop.width, crop.height);
  const stand = buildStandScene(part, {
    lines: true,
    ...(view === 'plan' ? { cutMm: formPlanHeight() } : {}),
  });
  paintModel(renderer, stand, orthoCamera(orbitBasis(PRESETS[view]), drawingFrame(view)), model);
  stand.dispose();
  const tris = partTriangles(part);
  const numbers = sheetNumbers(tris, view);
  const overlay = cropPanel(view, k, image);
  paintOverlay(overlay, {
    view,
    k,
    model: modelOutline(tris, view),
    drawn: drawnLines(view),
    worst: numbers.rows.map((row) => row.deviation?.worst ?? null),
  });
  const frame = drawingViews[view];
  const [left, , right] = frame.crop;
  const mmPerPx =
    (linearMm(frame.horizontal, right) - linearMm(frame.horizontal, left)) / (right - left);
  const cut = view === 'plan' ? `, разрез на высоте ${String(formPlanHeight())} мм` : '';
  const drawingLine = sampleLabel(drawing);
  return {
    figures: [
      {
        canvas: model,
        caption: [
          `Модель: ортогональная проекция в масштабе чертежа${cut}`,
          `${Math.abs(mmPerPx / k)
            .toFixed(2)
            .replace('.', ',')} мм на пиксель листа`,
        ],
      },
      {
        canvas: drawing.found ? crop : messagePanel(crop.width, crop.height, MISSING_SAMPLE),
        caption: [`Чертёж [Ч], ${frame.title.toLowerCase()}`, drawingLine],
      },
      {
        canvas: overlay,
        caption: [
          'Наложение по опорам вида: контур модели красный, точки оцифровки синие,',
          'дорога, оси колёс и ось симметрии зелёные; 1 и 2 — места наибольшего отклонения',
        ],
      },
    ],
    numbers: [
      ...numberLines(view, numbers).map((line, i) => `${String(i + 1)}. ${line}`),
      `Допуск оцифровки ${String(numbers.toleranceMm)} мм. Чертёж: ${drawingLine}.`,
    ],
  };
}

/** Metres with a decimal comma, as the captions are written. */
const formatM = (metres: number): string => String(metres).replace('.', ',');

async function photoFigures(
  renderer: WebGLRenderer,
  part: BuiltPart,
  sheet: FormSheet,
  base: string,
): Promise<{ figures: Figure[]; numbers: string[] }> {
  const preset = PRESETS[sheet.id];
  const stand = buildStandScene(part, { lines: preset.ortho });
  const model = scenePanel(PHOTO_PANEL.width, PHOTO_PANEL.height);
  const basis = orbitBasis(preset);
  const aspect = PHOTO_PANEL.width / PHOTO_PANEL.height;
  const camera = preset.eye
    ? eyeCamera(stand.bounds, preset.azimuth, aspect)
    : preset.ortho
      ? orthoCamera(basis, fitFrame(stand.bounds, basis, aspect))
      : perspectiveCamera(stand.bounds, basis, aspect);
  paintModel(renderer, stand, camera, model);
  stand.dispose();
  const kind = preset.ortho
    ? 'ортогональная проекция'
    : `перспектива с высоты глаз ${formatM(EYE.heightM)} м, ${formatM(EYE.cornerM)} м от угла кузова`;
  const figures: Figure[] = [
    { canvas: model, caption: [`Модель: ${sheet.title.toLowerCase()}, ${kind}`] },
  ];
  const loaded = await Promise.all(sheet.samples.map((sample) => loadSample(base, sample.file)));
  sheet.samples.forEach((sample, i) => {
    const file = loaded[i] ?? { file: sample.file, found: false };
    const { width, height } = PHOTO_PANEL;
    figures.push({
      canvas: file.found
        ? photoPanel(width, height, file.image)
        : messagePanel(width, height, MISSING_SAMPLE),
      caption: [
        `${sample.machine}: ${sample.shows}`,
        sampleLabel(file),
        ...(sample.note === undefined ? [] : [`Пометка: ${sample.note}`]),
      ],
    });
  });
  const machines = new Set(sheet.samples.filter((_, i) => loaded[i]?.found).map((s) => s.machine));
  const numbers = machines.size < 2 ? [`Признаки листа: ${ONE_SAMPLE_NOTE}.`] : [];
  return { figures, numbers };
}

async function fill(root: HTMLElement, options: StandOptions, id: FormSheetId): Promise<void> {
  const sheet = formSheet(id);
  const part = buildBodyShell(options.quality);
  const main = element('main', `sheet sheet-${sheet.kind} sheet-${id}`);
  const header = element('header', 'sheet-header');
  header.append(
    element('h1', undefined, `Форма кузова: ${sheet.title}`),
    element(
      'p',
      'sheet-meta',
      `Коммит ${options.commit} · качество ${options.quality} · узел ${part.id}`,
    ),
  );
  main.append(header);
  root.append(main);
  const glCanvas = document.createElement('canvas');
  const renderer = makeStandRenderer(glCanvas);
  try {
    const content =
      sheet.kind === 'drawing'
        ? drawingFigures(
            renderer,
            part,
            id as DrawingViewId,
            await loadSample(options.samples, drawingViews[id as DrawingViewId].image),
          )
        : await photoFigures(renderer, part, sheet, options.samples);
    const panels = element('div', 'sheet-panels');
    panels.append(...content.figures.map(figure));
    const numbers = element('section', 'sheet-numbers');
    numbers.setAttribute('aria-label', 'Числа листа');
    for (const line of content.numbers) numbers.append(element('p', undefined, line));
    main.append(panels, numbers);
  } finally {
    renderer.dispose();
  }
}

/** Assembles the sheet; body[data-ready] turns true when every panel is painted and the fonts are in. */
export function mountSheet(root: HTMLElement, options: StandOptions, id: FormSheetId): () => void {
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
