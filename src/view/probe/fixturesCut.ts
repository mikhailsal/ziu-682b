// Section fixtures: closed bodies, overlapping pipes at joints, and thin sheets with thickness.
// The camera looks along -z from the removed side; the plane z = 0 keeps z <= 0. At each named
// point inside the section the cap colour is expected, at each point outside no cap; a grid over
// the whole picture checks the rest except a margin around every border.
import { Vector3 } from 'three';
import type { WebGLRenderer } from 'three';
import { boxShape, closedTube, sphereShape } from './geometry';
import { BODY, capCheck, gridCheck, Rig } from './kit';
import type { CheckResult } from './kit';
import { SectionCut } from '../render/section';
import type { Counting } from '../render/section';
import { controlRow, rowFrom } from './table';
import type { Row } from './table';

const SIZE = { width: 320, height: 240 };
const CAP_COLOR = 0xff00ff;

function cutRig(
  renderer: WebGLRenderer,
  camera: { fov: number; z: number },
  counting: Counting,
): Rig {
  const rig = new Rig(renderer, SIZE.width, SIZE.height, camera);
  const section = new SectionCut(CAP_COLOR, counting);
  section.setPlane(new Vector3(0, 0, -1), 0);
  rig.pipeline.section = section;
  return rig;
}

const ring = (
  x: number,
  y: number,
  cx: number,
  cy: number,
  inner: number,
  outer: number,
): boolean => {
  const d = Math.hypot(x - cx, y - cy);
  return d > inner && d < outer;
};

/** Pipes of one joint: A along z, B along x through it, C along y; the walls overlap. */
function jointRig(renderer: WebGLRenderer, counting: Counting): Rig {
  const rig = cutRig(renderer, { fov: 30, z: 3 }, counting);
  const a = closedTube(0.3, 0.22, 2, 48);
  const b = closedTube(0.12, 0.07, 3.2, 32);
  const c = closedTube(0.12, 0.07, 2.2, 32);
  rig.addBody(a, BODY, new Vector3(0, 0, 0)).rotation.x = Math.PI / 2;
  rig.addBody(b, BODY, new Vector3(0, 0, 0)).rotation.z = Math.PI / 2;
  rig.addBody(c, BODY, new Vector3(-0.8, 0, 0));
  return rig;
}

const jointSolid = (x: number, y: number): boolean =>
  ring(x, y, 0, 0, 0.22, 0.3) ||
  (Math.abs(x) < 1.6 && Math.abs(y) > 0.07 && Math.abs(y) < 0.12) ||
  (Math.abs(y) < 1.1 && Math.abs(x + 0.8) > 0.07 && Math.abs(x + 0.8) < 0.12);

function jointChecks(rig: Rig): CheckResult[] {
  const at = (x: number, y: number): Vector3 => new Vector3(x, y, 0);
  return [
    capCheck(rig, 'стенка трубы A', at(0.26, -0.05), true),
    capCheck(rig, 'стык стенок A и B (счёт 2)', at(0.26, 0.095), true),
    capCheck(rig, 'стенка B внутри канала A', at(0, 0.095), true),
    capCheck(rig, 'стык стенок B и C (счёт 2)', at(-0.705, 0.095), true),
    capCheck(rig, 'канал A', at(0, -0.02), false),
    capCheck(rig, 'канал B вне A', at(0.7, 0.02), false),
    capCheck(rig, 'вне труб', at(0.6, 0.5), false),
    gridCheck(rig, jointSolid, 3),
  ];
}

/** Closed bodies: a box, a sphere and a pipe with a bore. */
function closedRows(renderer: WebGLRenderer): Row {
  const rig = cutRig(renderer, { fov: 30, z: 5 }, 'wrap');
  rig.addBody(boxShape(0.8, 0.6, 2), BODY, new Vector3(-0.9, 0.3, 0));
  rig.addBody(sphereShape(0.5, 48), BODY, new Vector3(0.3, 0.2, 0));
  rig.addBody(closedTube(0.35, 0.2, 2, 48), BODY, new Vector3(1.3, -0.2, 0)).rotation.x =
    Math.PI / 2;
  rig.render();
  const solid = (x: number, y: number): boolean =>
    (Math.abs(x + 0.9) < 0.4 && Math.abs(y - 0.3) < 0.3) ||
    Math.hypot(x - 0.3, y - 0.2) < 0.5 ||
    ring(x, y, 1.3, -0.2, 0.2, 0.35);
  const at = (x: number, y: number): Vector3 => new Vector3(x, y, 0);
  const checks = [
    capCheck(rig, 'центр бруса', at(-0.9, 0.3), true),
    capCheck(rig, 'центр шара', at(0.3, 0.2), true),
    capCheck(rig, 'стенка трубы', at(1.575, -0.2), true),
    capCheck(rig, 'канал трубы', at(1.3, -0.2), false),
    capCheck(rig, 'вне тел', at(0, -0.9), false),
    gridCheck(rig, solid, 3),
  ];
  rig.dispose();
  return rowFrom(
    'cap-closed',
    'Закрытие среза на замкнутых телах (брус, шар, труба с каналом)',
    checks,
  );
}

function jointRows(renderer: WebGLRenderer): Row[] {
  const wrap = jointRig(renderer, 'wrap');
  wrap.render();
  const wrapChecks = jointChecks(wrap);
  wrap.dispose();
  const parity = jointRig(renderer, 'parity');
  parity.render();
  const overlapOnly = jointChecks(parity).filter((check) => check.name.includes('счёт 2'));
  parity.dispose();
  return [
    rowFrom(
      'cap-joints',
      'Закрытие среза в стыках труб, счёт прибавлением и вычитанием',
      wrapChecks,
    ),
    controlRow(
      'cap-joints-parity',
      'Контроль: счёт по чётности в тех же стыках (должен давать «нет»)',
      overlapOnly,
      'отвергнутый вариант: в стыке стенок чётность стирает закрытие',
    ),
  ];
}

const sheetSolid = (x: number, y: number): boolean =>
  Math.abs(y) < 0.0025 || (Math.abs(x - 0.03) < 0.0025 && y > -0.03 && y < 0.09);

/** Two sheets 5 mm thick: a plate and a gusset that crosses it. */
function sheetRow(renderer: WebGLRenderer): Row {
  const rig = cutRig(renderer, { fov: 4, z: 2 }, 'wrap');
  rig.addBody(boxShape(0.5, 0.005, 1), BODY, new Vector3(0, 0, 0));
  rig.addBody(boxShape(0.005, 0.12, 1), BODY, new Vector3(0.03, 0.03, 0));
  rig.render();
  const at = (x: number, y: number): Vector3 => new Vector3(x, y, 0);
  const checks = [
    capCheck(rig, 'лист', at(-0.06, 0), true),
    capCheck(rig, 'косынка над листом', at(0.03, 0.05), true),
    capCheck(rig, 'косынка под листом', at(0.03, -0.015), true),
    capCheck(rig, 'стык листа и косынки (счёт 2)', at(0.03, 0), true),
    capCheck(rig, 'над листом', at(-0.06, 0.02), false),
    capCheck(rig, 'под листом', at(-0.06, -0.01), false),
    gridCheck(rig, sheetSolid, 2),
  ];
  const strip =
    rig.project(new Vector3(0, 0.0025, 0))[1] - rig.project(new Vector3(0, -0.0025, 0))[1];
  rig.dispose();
  return rowFrom(
    'cap-sheet',
    'Закрытие среза на тонком листе с толщиной',
    checks,
    `лист 5 мм виден полосой около ${strip.toFixed(1)} px`,
  );
}

/** All section rows, one per combination. */
export function sectionRows(renderer: WebGLRenderer): Row[] {
  const rows: Row[] = [closedRows(renderer)];
  rows.push(...jointRows(renderer), sheetRow(renderer));
  return rows;
}
