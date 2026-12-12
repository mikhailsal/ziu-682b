// Pan, magnify, and clip the *pair*. Changing the blend or the lens must never refit the frame.
import { element } from '../dom';
import { frontExtents, type Match, type Point } from './camera';
import type { Plate } from './plates';

interface Frame extends Point {
  readonly scale: number;
}
function fitted(stage: HTMLElement, plate: Plate, rows: readonly Match[], crop: boolean): Frame {
  const extent = [...frontExtents(plate), ...rows.map((m) => m.observed)];
  const xs = extent.map((m) => m.x);
  const ys = extent.map((m) => m.y);
  const span = Math.max(...xs) - Math.min(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  const margin = Math.max(bottom - top, span) * 0.1;
  const left = crop ? Math.max(0, Math.min(...xs) - margin) : 0;
  const right = crop ? Math.min(plate.width, Math.max(...xs) + margin) : plate.width;
  const y0 = crop ? Math.max(0, top - margin) : 0;
  const y1 = crop ? Math.min(plate.height, bottom + margin) : plate.height;
  const scale = Math.min(stage.clientWidth / (right - left), stage.clientHeight / (y1 - y0));
  return {
    x: (stage.clientWidth - (right + left) * scale) / 2,
    y: (stage.clientHeight - (y0 + y1) * scale) / 2,
    scale,
  };
}

function annotate(canvas: HTMLCanvasElement, frame: Frame, rows: readonly Match[]): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const dpr = window.devicePixelRatio;
  canvas.width = Math.round(canvas.clientWidth * dpr);
  canvas.height = Math.round(canvas.clientHeight * dpr);
  context.scale(dpr, dpr);
  const colours = getComputedStyle(canvas);
  const dark = colours.getPropertyValue('--color-app');
  const blue = colours.getPropertyValue('--color-pneumatic');
  const orange = colours.getPropertyValue('--color-high-voltage');
  const yellow = colours.getPropertyValue('--color-low-voltage');
  for (const row of rows) {
    const x = frame.x + row.observed.x * frame.scale,
      y = frame.y + row.observed.y * frame.scale;
    const u = frame.x + row.projected.x * frame.scale,
      v = frame.y + row.projected.y * frame.scale;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(u, v);
    context.moveTo(x + 5, y);
    context.arc(x, y, 5, 0, 2 * Math.PI);
    context.lineWidth = 4;
    context.strokeStyle = dark;
    context.stroke();
    context.lineWidth = 2;
    context.strokeStyle = row.check ? yellow : blue;
    context.stroke();
    context.beginPath();
    context.moveTo(u - 5, v);
    context.lineTo(u + 5, v);
    context.moveTo(u, v - 5);
    context.lineTo(u, v + 5);
    context.lineWidth = 4;
    context.strokeStyle = dark;
    context.stroke();
    context.lineWidth = 2;
    context.strokeStyle = orange;
    context.stroke();
  }
}

function gestures(
  stage: HTMLElement,
  move: (dx: number, dy: number) => void,
  zoom: (ratio: number, x: number, y: number) => void,
): void {
  const hands = new Map<number, Point>();
  stage.onpointerdown = (event) => {
    stage.setPointerCapture(event.pointerId);
    hands.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  stage.onlostpointercapture = (event) => {
    hands.delete(event.pointerId);
  };
  stage.onpointermove = (event) => {
    const prev = hands.get(event.pointerId);
    if (!prev) return;
    const x = event.clientX,
      y = event.clientY;
    const other = Array.from(hands.values()).find((p) => p !== prev);
    if (other) {
      const rect = stage.getBoundingClientRect();
      const from = Math.hypot(other.x - prev.x, other.y - prev.y);
      if (from > 1)
        zoom(Math.hypot(other.x - x, other.y - y) / from, other.x - rect.left, other.y - rect.top);
    } else move(x - prev.x, y - prev.y);
    hands.set(event.pointerId, { x, y });
  };
  stage.onwheel = (e) => {
    e.preventDefault();
    const rect = stage.getBoundingClientRect();
    zoom(Math.exp(-e.deltaY * 0.002), e.clientX - rect.left, e.clientY - rect.top);
  };
}

export function viewport() {
  const stage = element('div', 'match-stage');
  stage.tabIndex = 0;
  stage.setAttribute(
    'aria-label',
    'Сравнение лобовой части. Колесо меняет масштаб, перетаскивание двигает кадр.',
  );
  const pair = element('div', 'match-pair');
  const photo = element('canvas', 'match-photo');
  const model = element('canvas', 'match-model');
  const dots = element('canvas', 'match-dots');
  dots.hidden = true;
  const scaleText = element('output', 'match-scale');
  let current: Plate | undefined;
  let frame: Frame = { x: 0, y: 0, scale: 1 };
  let rows: readonly Match[] = [];
  let crop = true;
  pair.append(photo, model);
  stage.append(pair, dots);
  function draw(): void {
    pair.style.transform = `translate(${String(frame.x)}px, ${String(frame.y)}px) scale(${String(frame.scale)})`;
    scaleText.value = `${String(Math.round(frame.scale * 100))} %`;
    if (!dots.hidden) annotate(dots, frame, rows);
  }
  function fit(front: boolean): void {
    crop = front;
    if (current) frame = fitted(stage, current, rows, crop);
    draw();
  }
  function zoom(ratio: number, x = stage.clientWidth / 2, y = stage.clientHeight / 2): void {
    const scale = Math.max(0.07, Math.min(frame.scale * ratio, 32));
    const share = scale / frame.scale;
    frame = { x: x + (frame.x - x) * share, y: y + (frame.y - y) * share, scale };
    draw();
  }
  gestures(
    stage,
    (dx, dy) => {
      frame = { ...frame, x: frame.x + dx, y: frame.y + dy };
      draw();
    },
    zoom,
  );
  stage.ondblclick = () => {
    fit(true);
  };
  const resize = new ResizeObserver(() => {
    fit(crop);
  });
  resize.observe(stage);
  return {
    stage,
    photo,
    model,
    fit,
    zoom,
    scaleText,
    show(plate: Plate, marks: readonly Match[]) {
      current = plate;
      rows = marks;
      pair.style.width = String(plate.width) + 'px';
      pair.style.height = String(plate.height) + 'px';
      fit(crop);
    },
    mark(marks: readonly Match[], visible: boolean) {
      rows = marks;
      dots.hidden = !visible;
      draw();
    },
    dispose: () => {
      resize.disconnect();
    },
  };
}
