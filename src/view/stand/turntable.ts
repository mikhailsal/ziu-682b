// Input of the stand: a pointer drag turns the part, the wheel zooms, the arrow keys turn it by steps.
import { clampElevation, type Orbit } from './cameras';

const DRAG_RAD_PER_PX = 0.008;
const KEY_STEP_RAD = (5 * Math.PI) / 180;

export interface TurntableState extends Orbit {
  /** 1 is the fitted view; larger is closer. */
  readonly zoom: number;
}

/** Calls `change` with the new state after every input; returns a function that stops listening. */
export function attachTurntable(
  canvas: HTMLCanvasElement,
  initial: TurntableState,
  change: (state: TurntableState) => void,
): () => void {
  let state = initial;
  let drag: { x: number; y: number } | null = null;
  const set = (next: TurntableState): void => {
    state = { ...next, elevation: clampElevation(next.elevation) };
    change(state);
  };
  const down = (event: PointerEvent): void => {
    drag = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent): void => {
    if (drag === null) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag = { x: event.clientX, y: event.clientY };
    set({
      ...state,
      azimuth: state.azimuth - dx * DRAG_RAD_PER_PX,
      elevation: state.elevation + dy * DRAG_RAD_PER_PX,
    });
  };
  const up = (): void => {
    drag = null;
  };
  const wheel = (event: WheelEvent): void => {
    event.preventDefault();
    const zoom = Math.min(20, Math.max(0.3, state.zoom * Math.exp(-event.deltaY * 0.001)));
    set({ ...state, zoom });
  };
  const key = (event: KeyboardEvent): void => {
    const turns: Record<string, readonly [number, number]> = {
      ArrowLeft: [KEY_STEP_RAD, 0],
      ArrowRight: [-KEY_STEP_RAD, 0],
      ArrowUp: [0, KEY_STEP_RAD],
      ArrowDown: [0, -KEY_STEP_RAD],
    };
    const turn = turns[event.key];
    if (turn === undefined) return;
    event.preventDefault();
    set({ ...state, azimuth: state.azimuth + turn[0], elevation: state.elevation + turn[1] });
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('keydown', key);
  return () => {
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
    canvas.removeEventListener('wheel', wheel);
    canvas.removeEventListener('keydown', key);
  };
}
