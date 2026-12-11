// The overlay of a drawing sheet of a detailed stage: over the crop of the drawing, the outline of
// every compared part of the model and the points read from the drawing for it, with the place of
// the greatest deviation of each outline numbered as in the numbers block.
import { drawingViews, type DrawingViewId } from '../../data/index';
import {
  frontOutlineDeviation,
  type Deviation,
  type FrontOutlineCheck,
  type Pt,
  type Tri,
} from '../../model/index';
import { formatMm, formatPlace } from './sheetNumbers';
import { context2d, OVERLAY, viewToPanel, type Crop } from './sheetPaint';

const AXIS_INDEX = { x: 0, y: 1, z: 2 } as const;

export interface FeatureRow {
  readonly check: FrontOutlineCheck;
  readonly deviation: Deviation;
}

export function featureRows(checks: readonly FrontOutlineCheck[]): FeatureRow[] {
  return checks.map((check) => ({ check, deviation: frontOutlineDeviation(check) }));
}

/** The lines of the numbers block: one per outline, then what was left out and why. */
export function featureLines(view: DrawingViewId, rows: readonly FeatureRow[]): string[] {
  return rows.map(({ check, deviation }, i) => {
    const left =
      check.left === undefined
        ? ''
        : `; сравнено точек ${String(check.points.length)} из ${String(check.outline.points.length)}: ${check.left}`;
    return `${String(i + 1)}. ${check.outline.title}: наибольшее ${formatMm(deviation.maxMm)}, среднее ${formatMm(deviation.meanMm)}, место наибольшего ${formatPlace(view, deviation.worst)}${left}`;
  });
}

/** The compared triangles of the model as a filled shape on a canvas of the panel's size. */
function mask(
  panel: HTMLCanvasElement,
  tris: readonly Tri[],
  view: DrawingViewId,
  at: (point: Pt) => Pt,
): HTMLCanvasElement {
  const frame = drawingViews[view];
  const [iu, iv] = [AXIS_INDEX[frame.horizontal.axis], AXIS_INDEX[frame.vertical.axis]];
  const canvas = document.createElement('canvas');
  canvas.width = panel.width;
  canvas.height = panel.height;
  const context = context2d(canvas);
  context.fillStyle = OVERLAY.model;
  context.strokeStyle = OVERLAY.model;
  context.lineWidth = 0.5;
  for (const tri of tris) {
    context.beginPath();
    tri.points.forEach((point, i) => {
      const [x, y] = at([point[iu], point[iv]]);
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
    context.fill();
    context.stroke();
  }
  return canvas;
}

/** The edge of a filled shape: the shape spread by `width` pixels with the shape itself taken out. */
function edge(shape: HTMLCanvasElement, width: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = shape.width;
  canvas.height = shape.height;
  const context = context2d(canvas);
  for (let turn = 0; turn < 8; turn += 1) {
    const angle = (turn * Math.PI) / 4;
    context.drawImage(shape, Math.cos(angle) * width, Math.sin(angle) * width);
  }
  context.globalCompositeOperation = 'destination-out';
  context.drawImage(shape, 0, 0);
  return canvas;
}

export interface FeatureOverlay {
  readonly view: DrawingViewId;
  readonly k: number;
  readonly crop: Crop;
  readonly rows: readonly FeatureRow[];
}

/** Paints the overlay onto a copy of the crop panel. */
export function paintFeatureOverlay(panel: HTMLCanvasElement, input: FeatureOverlay): void {
  const context = context2d(panel);
  const at = viewToPanel(input.view, input.k, input.crop);
  // the drawing is lightened so the coloured lines stand out on its black lines
  context.fillStyle = 'rgb(255 255 255 / 45%)';
  context.fillRect(0, 0, panel.width, panel.height);
  for (const { check } of input.rows) {
    const shape = mask(panel, check.tris, input.view, at);
    context.globalAlpha = 0.1;
    context.drawImage(shape, 0, 0);
    context.globalAlpha = 1;
    context.drawImage(edge(shape, 1.5), 0, 0);
  }
  context.fillStyle = OVERLAY.drawn;
  for (const { check } of input.rows) {
    for (const point of check.points) {
      const [x, y] = at(point);
      context.beginPath();
      context.arc(x, y, 2.5, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.strokeStyle = OVERLAY.worst;
  context.fillStyle = OVERLAY.worst;
  context.lineWidth = 2;
  context.font = 'bold 18px sans-serif';
  input.rows.forEach(({ deviation }, i) => {
    const [x, y] = at(deviation.worst);
    context.beginPath();
    context.arc(x, y, 12, 0, Math.PI * 2);
    context.stroke();
    context.fillText(String(i + 1), x + 14, y - 10);
  });
}
