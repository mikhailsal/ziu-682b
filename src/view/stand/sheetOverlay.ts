// The overlay panel of a drawing sheet: the crop of the drawing with the outline of the model, the
// digitized points, the road and the wheel axes drawn over it through the anchors of the view.
import { drawingViews, type DrawingViewId } from '../../data/index';
import type { Pt } from '../../model/index';
import { context2d, OVERLAY, viewToPanel } from './sheetPaint';

export interface OverlayInput {
  readonly view: DrawingViewId;
  readonly k: number;
  readonly model: readonly (readonly Pt[])[];
  /** The digitized curves of the view, each its own line: a hidden stretch stays a gap. */
  readonly drawn: readonly (readonly Pt[])[];
  /** Places of the greatest deviation, numbered on the panel as in the numbers block. */
  readonly worst: readonly (Pt | null)[];
}

function polyline(context: CanvasRenderingContext2D, points: readonly Pt[]): void {
  context.beginPath();
  points.forEach(([x, y], i) => {
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();
}

/** The road (or the centre line on the plan) and the wheel axes X = 0 and X = 6025 mm. */
function referenceLines(context: CanvasRenderingContext2D, input: OverlayInput): void {
  const frame = drawingViews[input.view];
  const at = viewToPanel(input.view, input.k);
  const { width, height } = context.canvas;
  context.save();
  context.strokeStyle = OVERLAY.reference;
  context.lineWidth = 1.5;
  context.setLineDash([10, 5]);
  const horizontalAt = (v: number): void => {
    const y = at([0, v])[1];
    polyline(context, [
      [0, y],
      [width, y],
    ]);
  };
  const verticalAt = (u: number): void => {
    const x = at([u, 0])[0];
    polyline(context, [
      [x, 0],
      [x, height],
    ]);
  };
  if (frame.vertical.axis === 'y') horizontalAt(0);
  if (frame.horizontal.axis === 'x') for (const x of [0, 6025]) verticalAt(x);
  if (frame.horizontal.axis === 'z') verticalAt(0);
  if (frame.vertical.axis === 'z') horizontalAt(0);
  context.restore();
}

function worstMarks(context: CanvasRenderingContext2D, input: OverlayInput): void {
  const at = viewToPanel(input.view, input.k);
  context.save();
  context.strokeStyle = OVERLAY.worst;
  context.fillStyle = OVERLAY.worst;
  context.lineWidth = 2.5;
  context.font = 'bold 20px sans-serif';
  input.worst.forEach((place, i) => {
    if (place === null) return;
    const [x, y] = at(place);
    context.beginPath();
    context.arc(x, y, 16, 0, Math.PI * 2);
    context.stroke();
    context.fillText(String(i + 1), x + 18, i === 0 ? y - 14 : y + 30);
  });
  context.restore();
}

/** Paints the overlay onto a copy of the crop panel. */
export function paintOverlay(panel: HTMLCanvasElement, input: OverlayInput): void {
  const context = context2d(panel);
  // the drawing is lightened so the coloured lines stand out on its black lines
  context.fillStyle = 'rgb(255 255 255 / 45%)';
  context.fillRect(0, 0, panel.width, panel.height);
  referenceLines(context, input);
  const at = viewToPanel(input.view, input.k);
  context.strokeStyle = OVERLAY.model;
  context.lineWidth = 2;
  context.lineJoin = 'round';
  for (const line of input.model) polyline(context, line.map(at));
  context.strokeStyle = OVERLAY.drawn;
  context.fillStyle = OVERLAY.drawn;
  context.lineWidth = 1;
  context.setLineDash([4, 3]);
  for (const line of input.drawn) polyline(context, line.map(at));
  context.setLineDash([]);
  for (const point of input.drawn.flat()) {
    const [x, y] = at(point);
    context.beginPath();
    context.arc(x, y, 3, 0, Math.PI * 2);
    context.fill();
  }
  worstMarks(context, input);
}
