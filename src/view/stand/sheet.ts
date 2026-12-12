// A comparison sheet of the stage «форма кузова» (plan, section 7.6): for a view of the drawing the
// model at the drawing's scale, the crop of the drawing and their overlay with the deviation numbers;
// for the left side, the roof and the three-quarter views the model next to sample photographs.
import type { WebGLRenderer } from 'three';
import {
  drawingViews,
  formSheet,
  ONE_SAMPLE_NOTE,
  type DrawingViewId,
  type FormSample,
  type FormSheet,
  type FormSheetId,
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
import {
  formatMm,
  linearMm,
  modelOutline,
  numberLines,
  scaleGap,
  sheetNumbers,
} from './sheetNumbers';
import { paintOverlay } from './sheetOverlay';
import {
  cropPanel,
  messagePanel,
  paintModel,
  photoPanel,
  scenePanel,
  type Crop,
} from './sheetPaint';
import { buildStandScene } from './standScene';
import { formPlanHeight, makeStandRenderer } from './viewer';

/** Pixels of the sheet per pixel of the drawing, per view: the narrow end views are enlarged. */
const DRAWING_SCALE: Readonly<Record<DrawingViewId, number>> = {
  'side-right': 1,
  front: 1.5,
  rear: 1.5,
  plan: 1,
};
export const PHOTO_PANEL = { width: 940, height: 600 } as const;

export interface Figure {
  readonly canvas: HTMLCanvasElement;
  readonly caption: readonly string[];
}

export function figure({ canvas, caption }: Figure): HTMLElement {
  const node = element('figure', 'sheet-panel');
  const text = element('figcaption');
  for (const line of caption) text.append(element('span', undefined, line));
  node.append(canvas, text);
  return node;
}

/**
 * The caption lines that say where the render and the drawing part by height: the render keeps one
 * scale from the road to the roof, the drawing does not (`form-drawing-height-scale`). The overlay
 * and the numbers go through every anchor of the drawing, so they carry no such gap.
 */
export function heightNote(view: DrawingViewId, k: number): string[] {
  const gap = scaleGap(drawingViews[view].vertical);
  if (gap === null) return [];
  const px = (gap.gapPx * k).toFixed(1).replace('.', ',');
  return [
    'У модели масштаб по высоте один, чертёж у дороги растянут:',
    `на уровне ${String(gap.levelMm)} мм панели расходятся на ${formatMm(gap.gapMm)} (${px} px); наложение пересчитано по чертежу`,
  ];
}

/** The camera frame that shows exactly a crop of the view: the model at the drawing's scale. */
export function drawingFrame(view: DrawingViewId, crop: Crop = drawingViews[view].crop): Frame {
  const frame = drawingViews[view];
  const basis = orbitBasis(PRESETS[view]);
  const [left, top, right, bottom] = crop;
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
  const stand = buildStandScene(
    { parts: [part] },
    { lines: true, look: 'form', ...(view === 'plan' ? { cutMm: formPlanHeight() } : {}) },
    renderer,
  );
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
          ...heightNote(view, k),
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
      ...(view === 'front' || view === 'plan'
        ? [
            'Здесь показано полное отклонение от чертежа. Ниже бокового молдинга кузов сужается по снимку 1503104.',
          ]
        : []),
    ],
  };
}

/** Metres with a decimal comma, as the captions are written. */
export const formatM = (metres: number): string => String(metres).replace('.', ',');

/** The panels of the photographs of a sheet, and the line that says one machine is not enough. */
export async function sampleFigures(
  samples: readonly FormSample[],
  base: string,
): Promise<{ figures: Figure[]; numbers: string[] }> {
  const loaded = await Promise.all(samples.map((sample) => loadSample(base, sample.file)));
  const { width, height } = PHOTO_PANEL;
  const figures = samples.map((sample, i): Figure => {
    const file = loaded[i] ?? { file: sample.file, found: false };
    return {
      canvas: file.found
        ? photoPanel(width, height, file.image)
        : messagePanel(width, height, MISSING_SAMPLE),
      caption: [
        `${sample.machine}: ${sample.shows}`,
        sampleLabel(file),
        ...(sample.note === undefined ? [] : [`Пометка: ${sample.note}`]),
      ],
    };
  });
  const machines = new Set(samples.filter((_, i) => loaded[i]?.found).map((s) => s.machine));
  return { figures, numbers: machines.size < 2 ? [`Признаки листа: ${ONE_SAMPLE_NOTE}.`] : [] };
}

async function photoFigures(
  renderer: WebGLRenderer,
  part: BuiltPart,
  sheet: FormSheet,
  base: string,
): Promise<{ figures: Figure[]; numbers: string[] }> {
  const preset = PRESETS[sheet.id];
  const stand = buildStandScene({ parts: [part] }, { lines: preset.ortho, look: 'form' }, renderer);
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
  const samples = await sampleFigures(sheet.samples, base);
  return {
    figures: [
      { canvas: model, caption: [`Модель: ${sheet.title.toLowerCase()}, ${kind}`] },
      ...samples.figures,
    ],
    numbers: samples.numbers,
  };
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
