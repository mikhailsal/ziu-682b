import { useEffect, useRef, useState } from 'react';
import { mountTestScene } from '../view/index';

/** The canvas with the test object of milestone 0; without WebGL2 a visible line says why. */
export function TestScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return undefined;
    const cleanup = mountTestScene(canvas);
    if (canvas.dataset.webgl === 'unavailable')
      queueMicrotask(() => {
        setUnavailable(true);
      });
    return cleanup;
  }, []);
  return (
    <>
      <canvas
        ref={canvasRef}
        className="app-scene"
        role="img"
        aria-label="Проверочная сцена WebGL: один куб"
      />
      {unavailable && (
        <p role="status">
          Сцена не показана: браузер не дал WebGL2. Включите аппаратное ускорение или откройте сайт
          в другом браузере.
        </p>
      )}
    </>
  );
}
