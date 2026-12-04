// Outline fixtures: the contour of a selected node dashed through an obstacle.
import { Matrix4, MeshBasicMaterial, Vector3 } from 'three';
import type { WebGLRenderer } from 'three';
import { PartBatch } from '../render/batch';
import { assignOpaque } from '../render/layers';
import { boxShape } from './geometry';
import { BODY, EQUIPMENT, LIGHT_CONTOUR, near, Rig, rgb } from './kit';
import type { CheckResult } from './kit';
import { rowFrom } from './table';
import type { Row } from './table';

/** The part is outlined; a wall hides its right half; the hidden part of the contour is dashed. */
export function dashedRow(renderer: WebGLRenderer): Row {
  const rig = new Rig(renderer, 320, 240, { fov: 30, z: 6 });
  const geometry = boxShape(1, 1, 0.8);
  const batch = new PartBatch(
    1,
    [{ geometry, matrix: new Matrix4() }],
    new MeshBasicMaterial({ color: rgb(BODY), toneMapped: false }),
  );
  assignOpaque(batch.mesh, false);
  rig.scene.add(batch.mesh);
  rig.addBody(boxShape(2, 3, 0.1), EQUIPMENT, new Vector3(1, 0, 1.5), false);
  rig.pipeline.outline.setSelection([{ geometry, world: () => new Matrix4() }]);
  rig.render();
  const edgeRow = Math.floor(rig.project(new Vector3(-0.4, 0.5, 0.4))[1]) - 1;
  const light = (x: number): boolean => near(rig.pixel(x, edgeRow), LIGHT_CONTOUR, 10);
  const span = (from: number): boolean[] => Array.from({ length: 16 }, (_, i) => light(from + i));
  const visibleFrom = Math.round(rig.project(new Vector3(-0.4, 0.5, 0.4))[0]);
  const hiddenFrom = Math.round(rig.project(new Vector3(0.1, 0.5, 0.4))[0]);
  const visible = span(visibleFrom).filter(Boolean).length;
  const hidden = span(hiddenFrom).filter(Boolean).length;
  const checks: CheckResult[] = [
    {
      name: 'контур над видимой частью кромки (16 px)',
      x: visibleFrom,
      y: edgeRow,
      expected: 'сплошная линия, 16 из 16',
      got: `${String(visible)} из 16`,
      ok: visible === 16,
    },
    {
      name: 'контур над кромкой, закрытой стеной (16 px)',
      x: hiddenFrom,
      y: edgeRow,
      expected: 'пунктир, от 4 до 12 из 16',
      got: `${String(hidden)} из 16`,
      ok: hidden >= 4 && hidden <= 12,
    },
  ];
  rig.dispose();
  return rowFrom(
    'outline-dashed',
    'Контур выбранного узла виден сквозь преграду пунктиром',
    checks,
  );
}
