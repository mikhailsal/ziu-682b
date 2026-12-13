// Input of the stand. A primary drag orbits the part. A secondary drag moves it in the view.
const DRAG_RAD_PER_PX = 0.008;
const KEY_STEP_RAD = (5 * Math.PI) / 180;
const turns: Record<string, readonly [number, number]> = {
  ArrowLeft: [KEY_STEP_RAD, 0],
  ArrowRight: [-KEY_STEP_RAD, 0],
  ArrowUp: [0, KEY_STEP_RAD],
  ArrowDown: [0, -KEY_STEP_RAD],
};

interface Controls {
  turn(azimuth: number, elevation: number): void;
  pan(dx: number, dy: number): void;
  zoom(factor: number): void;
  reset(): void;
}

interface Drag {
  readonly id: number;
  readonly pan: boolean;
  x: number;
  y: number;
}

/** Capture one pointer until its button is released, even if the drag leaves the canvas. */
export function attachTurntable(canvas: HTMLCanvasElement, controls: Controls): () => void {
  const listeners = new AbortController();
  const { signal } = listeners;
  let drag: Drag | null = null;
  const down = (event: PointerEvent): void => {
    if (drag || (event.button !== 0 && event.button !== 2)) return;
    const { clientX: x, clientY: y, pointerId: id } = event;
    drag = { id, pan: event.button === 2, x, y };
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(id);
  };
  const up = (event: PointerEvent): void => {
    if (drag?.id === event.pointerId) drag = null;
  };
  const move = (event: PointerEvent): void => {
    if (drag?.id !== event.pointerId) return;
    // With multiple mouse buttons down the first release arrives as pointermove.
    if (!(event.buttons & (drag.pan ? 2 : 1))) {
      up(event);
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (drag.pan) controls.pan(dx, dy);
    else controls.turn(-dx * DRAG_RAD_PER_PX, dy * DRAG_RAD_PER_PX);
  };
  const wheel = (event: WheelEvent): void => {
    event.preventDefault();
    controls.zoom(Math.exp(-event.deltaY * 0.001));
  };
  const key = (event: KeyboardEvent): void => {
    const turn = turns[event.key];
    if (turn) controls.turn(...turn);
    else if (event.key === 'Home') controls.reset();
    else return;
    event.preventDefault();
  };
  canvas.addEventListener('pointerdown', down, { signal });
  canvas.addEventListener('pointermove', move, { signal });
  canvas.addEventListener('pointerup', up, { signal });
  canvas.addEventListener('pointercancel', up, { signal });
  canvas.addEventListener('lostpointercapture', up, { signal });
  canvas.addEventListener(
    'contextmenu',
    (event) => {
      event.preventDefault();
    },
    { signal },
  );
  canvas.addEventListener('wheel', wheel, { passive: false, signal });
  canvas.addEventListener('keydown', key, { signal });
  return () => {
    listeners.abort();
  };
}
