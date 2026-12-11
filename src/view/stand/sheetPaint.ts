// Painting of the panels of a comparison sheet on 2D canvases: the scene background, the model
// rendered by WebGL, the crop of the drawing, the overlay of outlines and the photographs.
import type { Camera, WebGLRenderer } from 'three';
import { drawingViews, viewAxisToPx, type DrawingViewId } from '../../data/index';
import type { Pt } from '../../model/index';
import type { StandScene } from './standScene';

/** Colours of the overlay on the white paper of the drawing. */
export const OVERLAY = {
  model: '#d4251c',
  drawn: '#1f5fd6',
  reference: '#1b9a4a',
  worst: '#c21fc9',
} as const;

function token(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value === '' ? fallback : value;
}

export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('no 2D canvas context');
  return context;
}

/** A panel canvas filled with the background of the scene (DESIGN.md: horizon below, top above). */
export function scenePanel(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const context = context2d(canvas);
  const gradient = context.createLinearGradient(0, canvas.height, 0, 0);
  gradient.addColorStop(0, token('--color-scene-horizon', '#3b4148'));
  gradient.addColorStop(1, token('--color-scene-top', '#2a2f35'));
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Renders the scene into the renderer's canvas at the panel's size and copies the frame over. */
export function paintModel(
  renderer: WebGLRenderer,
  stand: StandScene,
  camera: Camera,
  panel: HTMLCanvasElement,
): void {
  renderer.setPixelRatio(1);
  renderer.setSize(panel.width, panel.height, false);
  stand.light(camera);
  renderer.render(stand.scene, camera);
  context2d(panel).drawImage(renderer.domElement, 0, 0);
}

/** A white panel with a centred message: what stands in for a sample that is not there. */
export function messagePanel(width: number, height: number, text: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const context = context2d(canvas);
  context.fillStyle = '#f4f4f2';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#5a6066';
  context.font = `28px ${token('--font-text', 'sans-serif')}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, canvas.width / 2, canvas.height / 2);
  return canvas;
}

/** A rectangle of the image of the drawing, pixels: left, top, right, bottom. */
export type Crop = readonly [number, number, number, number];

/** The crop rectangle of a view of the drawing (or a part of it), scaled by k. */
export function cropPanel(
  view: DrawingViewId,
  k: number,
  image: ImageBitmap | null,
  crop: Crop = drawingViews[view].crop,
) {
  const [left, top, right, bottom] = crop;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((right - left) * k);
  canvas.height = Math.round((bottom - top) * k);
  const context = context2d(canvas);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (image !== null) {
    context.drawImage(
      image,
      left,
      top,
      right - left,
      bottom - top,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  }
  return canvas;
}

/** Millimetres of a view as pixels of its crop panel, through the anchors of the view. */
export function viewToPanel(
  view: DrawingViewId,
  k: number,
  crop: Crop = drawingViews[view].crop,
): (point: Pt) => Pt {
  const frame = drawingViews[view];
  const [left, top] = crop;
  return ([u, v]) => [
    (viewAxisToPx(frame.horizontal, u) - left) * k,
    (viewAxisToPx(frame.vertical, v) - top) * k,
  ];
}

/** Draws a photograph whole into the panel, centred, keeping its proportions. */
export function photoPanel(width: number, height: number, image: ImageBitmap): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const context = context2d(canvas);
  context.fillStyle = '#0e1012';
  context.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  context.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  return canvas;
}
