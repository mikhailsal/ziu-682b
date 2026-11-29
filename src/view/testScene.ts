// The test object of milestone 0 (task 0.4): one box drawn by WebGL2, so the end-to-end test can
// tell that three.js renders in the test browser. The museum scene replaces it in milestone K.
import {
  BoxGeometry,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from 'three';

/** Colours the end-to-end test looks for at the centre and in the corner of the canvas. */
export const TEST_OBJECT_RGB = [208, 64, 32] as const;
export const BACKGROUND_RGB = [16, 16, 16] as const;

function hex([r, g, b]: readonly [number, number, number]): number {
  return (r << 16) | (g << 8) | b;
}

/** Makes the renderer; the unit test passes one that fails like a browser without WebGL2. */
export type MakeRenderer = (canvas: HTMLCanvasElement) => WebGLRenderer;

// preserveDrawingBuffer lets the test read the pixels after the frame has been shown
const makeWebGLRenderer: MakeRenderer = (canvas) =>
  new WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });

/**
 * Draws the test object into the canvas and redraws it when the canvas changes size or gets its
 * context back after a GPU reset (data-webgl is "lost" in between). Without WebGL2 (switched off,
 * or no contexts left) the canvas is marked data-webgl="unavailable" and the rest of the page stays.
 * @returns a function that frees the WebGL resources
 */
export function mountTestScene(
  canvas: HTMLCanvasElement,
  makeRenderer: MakeRenderer = makeWebGLRenderer,
): () => void {
  let renderer: WebGLRenderer;
  try {
    renderer = makeRenderer(canvas);
  } catch {
    canvas.dataset.webgl = 'unavailable';
    return () => undefined;
  }
  canvas.dataset.webgl = 'ready';
  renderer.setClearColor(hex(BACKGROUND_RGB));
  const scene = new Scene();
  const geometry = new BoxGeometry(1, 1, 1);
  const material = new MeshBasicMaterial({ color: hex(TEST_OBJECT_RGB) });
  const box = new Mesh(geometry, material);
  box.rotation.set(0.5, 0.6, 0);
  scene.add(box);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 5;

  const draw = () => {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false);
    const aspect = width / height;
    camera.left = -aspect;
    camera.right = aspect;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    canvas.dataset.frames = String(Number(canvas.dataset.frames ?? '0') + 1);
  };
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  const lost = () => {
    canvas.dataset.webgl = 'lost';
  };
  const restored = () => {
    canvas.dataset.webgl = 'ready';
    draw();
  };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);
  draw();

  return () => {
    observer.disconnect();
    canvas.removeEventListener('webglcontextlost', lost);
    canvas.removeEventListener('webglcontextrestored', restored);
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  };
}
