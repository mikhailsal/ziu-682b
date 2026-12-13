// One part on the turntable of the stand: the canvas, the renderer and the camera of the preset.
import { Vector3, WebGLRenderer, type Camera } from 'three';
import { formCurve } from '../../data/index';
import type { Look } from '../look/materials';
import {
  FREE_ORBIT,
  PRESETS,
  clampElevation,
  eyeCamera,
  type Orbit,
  type Preset,
  fitFrame,
  orbitBasis,
  orthoCamera,
  panOffset,
  perspectiveCamera,
  scaleFrame,
} from './cameras';
import type { StandOptions } from './options';
import { buildStandScene, type StandScene, type StandSubject } from './standScene';
import { attachTurntable } from './turntable';

/** A renderer that keeps its frame for screenshots and honours the cut of the plan. */
export function makeStandRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.localClippingEnabled = true;
  return renderer;
}

function cameraFor(
  stand: StandScene,
  state: Orbit & { zoom: number },
  preset: Preset | null,
  size: { width: number; height: number },
  mmPerPx: number | null,
): Camera {
  const basis = orbitBasis(state);
  const aspect = size.width / size.height;
  if (preset?.eye === true) return eyeCamera(stand.bounds, state.azimuth, aspect, 1 / state.zoom);
  const ortho = preset?.ortho ?? false;
  if (!ortho) return perspectiveCamera(stand.bounds, basis, aspect, 1 / state.zoom);
  const frame =
    mmPerPx === null
      ? fitFrame(stand.bounds, basis, aspect)
      : scaleFrame(stand.bounds, basis, size, mmPerPx);
  const camera = orthoCamera(basis, frame);
  camera.zoom = state.zoom;
  camera.updateProjectionMatrix();
  return camera;
}

/**
 * Shows the subject and marks the canvas: data-webgl (ready, unavailable), data-frames, the draw
 * calls of the colour pass of the last frame with the backdrop, the ground and the lines in it
 * (data-frame-calls; the shadow map is drawn once, with the first frame, and is not in this number
 * in the frames after it), and the scale of an orthographic preset (data-mm-per-px). body[data-ready] turns true after the first frame.
 */
export function mountViewer(
  canvas: HTMLCanvasElement,
  subject: StandSubject,
  options: StandOptions,
  look: Look,
): () => void {
  let renderer: WebGLRenderer;
  try {
    renderer = makeStandRenderer(canvas);
  } catch {
    canvas.dataset.webgl = 'unavailable';
    document.body.dataset.ready = 'true';
    return () => undefined;
  }
  canvas.dataset.webgl = 'ready';
  const preset = options.view === null ? null : PRESETS[options.view];
  const stand = buildStandScene(
    subject,
    { lines: options.lines, look, ...(preset?.cut === true ? { cutMm: formPlanHeight() } : {}) },
    renderer,
  );
  // A shallow three-quarter turn shows both panes and the corner on the door side.
  const start =
    options.stage === 'front' ? { azimuth: Math.PI * 0.38, elevation: 0.08 } : FREE_ORBIT;
  const initial = { ...(preset ?? start), zoom: 1 };
  let state = initial;
  const pivot = stand.bounds.getCenter(new Vector3());
  const offset = new Vector3();
  const draw = (dx = 0, dy = 0): void => {
    const width = canvas.clientWidth || 1,
      height = canvas.clientHeight || 1;
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(width, height, false);
    const ortho = preset?.ortho ?? false;
    const camera = cameraFor(stand, state, preset, { width, height }, options.mmPerPx);
    if (dx || dy) offset.add(panOffset(camera, pivot, { width, height }, dx, dy));
    camera.position.add(offset);
    stand.light(camera);
    renderer.render(stand.scene, camera);
    canvas.dataset.frameCalls = String(renderer.info.render.calls);
    if (ortho && options.mmPerPx !== null) {
      canvas.dataset.mmPerPx = String(options.mmPerPx / state.zoom);
    }
    canvas.dataset.frames = String(Number(canvas.dataset.frames ?? '0') + 1);
  };
  const observer = new ResizeObserver(() => {
    draw();
  });
  observer.observe(canvas);
  const detach = attachTurntable(canvas, {
    pan: draw,
    turn(azimuth, elevation) {
      state = {
        ...state,
        azimuth: state.azimuth + azimuth,
        elevation: clampElevation(state.elevation + elevation),
      };
      draw();
    },
    zoom(factor) {
      state = { ...state, zoom: Math.min(20, Math.max(0.3, state.zoom * factor)) };
      draw();
    },
    reset() {
      state = initial;
      offset.set(0, 0, 0);
      draw();
    },
  });
  draw();
  requestAnimationFrame(markReady);
  return () => {
    detach();
    observer.disconnect();
    stand.dispose();
    renderer.dispose();
  };
}

function markReady(): void {
  document.body.dataset.ready = 'true';
}

/** The height of the horizontal section of the plan of the drawing, millimetres. */
export function formPlanHeight(): number {
  const height = formCurve('plan-contour').section?.heightMm;
  if (height === undefined) throw new Error('the plan curve has no section height');
  return height;
}
