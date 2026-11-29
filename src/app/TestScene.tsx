import { useEffect, useRef } from 'react';
import { mountTestScene } from '../view/index';

/** The canvas with the test object of milestone 0. */
export function TestScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    return canvas === null ? undefined : mountTestScene(canvas);
  }, []);
  return (
    <canvas ref={canvasRef} className="app-scene" aria-label="Проверочная сцена WebGL: один куб" />
  );
}
