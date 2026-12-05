// Fixture of the fallback: merged geometry with a table of index ranges keeps visibility, highlight
// colour and pick id of a part, as the batch does (second concession of ENG 18).
import { Color, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type { WebGLRenderer } from 'three';
import { assignOpaque } from '../render/layers';
import { MergedLayer } from '../render/ranges';
import { boxShape } from './geometry';
import { BACKGROUND, BODY, colorCheck, Rig, rgb } from './kit';
import type { CheckResult, Rgb } from './kit';
import { rowFrom } from './table';
import type { Row } from './table';

const HIGHLIGHT = new Color(1, 0.55, 0.2);
const HIGHLIGHTED: Rgb = [170, 94, 34];

export function mergedRow(renderer: WebGLRenderer): Row {
  const rig = new Rig(renderer, 320, 240, { fov: 30, z: 6 });
  const spots = [-1.5, -0.5, 0.5];
  const layer = new MergedLayer(
    spots.map((x, i) => ({ id: i + 1, geometry: boxShape(0.8, 0.8, 0.8).translate(x, 0, 0) })),
    new MeshBasicMaterial({ color: rgb(BODY), toneMapped: false }),
  );
  layer.mesh.userData.pickBase = 0;
  assignOpaque(layer.mesh, false);
  rig.scene.add(layer.mesh);
  const at = (x: number): Vector3 => new Vector3(x, 0, 0.4);
  const idCheck = (name: string, x: number, expected: number): CheckResult => {
    const [px, py] = rig.project(at(x));
    const got = rig.pipeline.ids.idAt((px / rig.width) * 2 - 1, -((py / rig.height) * 2 - 1));
    return {
      name,
      x: Math.round(px),
      y: Math.round(py),
      expected: `узел ${String(expected)}`,
      got: `узел ${String(got)}`,
      ok: got === expected,
    };
  };
  layer.setHighlight(3, HIGHLIGHT);
  layer.setVisible(2, false);
  layer.flush();
  rig.render({ ids: true });
  const checks = [
    colorCheck(rig, 'узел A виден', at(-1.5), BODY, 'цвет тела'),
    colorCheck(rig, 'скрытый узел B не виден', at(-0.5), BACKGROUND, 'фон'),
    colorCheck(rig, 'узел C с цветом подсветки', at(0.5), HIGHLIGHTED, 'тело с подсветкой'),
    idCheck('идентификатор узла A из таблицы диапазонов', -1.5, 1),
    idCheck('на месте скрытого B идентификатора нет', -0.5, 0),
    idCheck('идентификатор узла C', 0.5, 3),
  ];
  layer.setVisible(2, true);
  layer.flush();
  rig.render({ ids: true });
  checks.push(colorCheck(rig, 'B снова виден после показа', at(-0.5), BODY, 'цвет тела'));
  rig.dispose();
  return rowFrom(
    'merged-fallback',
    'Запасной вариант, слитая геометрия с таблицей диапазонов: видимость, подсветка, идентификатор узла',
    checks,
  );
}

/** Plain meshes (the inner details of a unit): the id of each comes from its own pickBase. */
export function separateRow(renderer: WebGLRenderer): Row {
  const rig = new Rig(renderer, 320, 240, { fov: 30, z: 6 });
  const material = new MeshBasicMaterial({ color: rgb(BODY), toneMapped: false });
  const ids = [11, 12, 13];
  ids.forEach((id, i) => {
    const mesh = new Mesh(boxShape(0.8, 0.8, 0.8), material);
    mesh.position.set(-1.5 + i, 0, 0);
    mesh.userData.pickBase = id;
    assignOpaque(mesh, false);
    rig.scene.add(mesh);
  });
  rig.render({ ids: true });
  const checks = ids.map((id, i): CheckResult => {
    const [px, py] = rig.project(new Vector3(-1.5 + i, 0, 0.4));
    const got = rig.pipeline.ids.idAt((px / rig.width) * 2 - 1, -((py / rig.height) * 2 - 1));
    return {
      name: `идентификатор отдельной детали ${String(id)}`,
      x: Math.round(px),
      y: Math.round(py),
      expected: `деталь ${String(id)}`,
      got: `деталь ${String(got)}`,
      ok: got === id,
    };
  });
  rig.dispose();
  return rowFrom(
    'separate-ids',
    'Отдельные детали узла: у каждой свой идентификатор в проходе',
    checks,
  );
}
