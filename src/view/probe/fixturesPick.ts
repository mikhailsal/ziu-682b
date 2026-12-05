// Fixtures of the batch (visibility, highlight, pick id, outline) and of picking by two methods.
// Four parts stand in one batch: A, B and C in a row and D, a wide wall behind them. Both pick
// methods are asked at the same screen points: the ray (three-mesh-bvh) and the identifier pass.
import { Color, Matrix4, Raycaster, Vector2, Vector3 } from 'three';
import type { Mesh, WebGLRenderer } from 'three';
import { PartBatch } from '../render/batch';
import { buildBvh, rayPick } from '../render/bvhPick';
import type { RayTarget } from '../render/bvhPick';
import { assignOpaque } from '../render/layers';
import { SectionCut } from '../render/section';
import { MeshBasicMaterial } from 'three';
import { boxShape } from './geometry';
import {
  addLayer,
  BLUE,
  BODY,
  colorCheck,
  DARK_CONTOUR,
  LIGHT_CONTOUR,
  near,
  RED,
  Rig,
  rgb,
  text,
} from './kit';
import type { CheckResult, Rgb } from './kit';
import { rowFrom } from './table';
import type { Row } from './table';

const SIZE = { width: 320, height: 240 };
export const HIGHLIGHT = new Color(1, 0.55, 0.2);
const HIGHLIGHTED: Rgb = [170, 94, 34];
const [A, B, C, D] = [1, 2, 3, 4];

export interface PickRig {
  rig: Rig;
  batch: PartBatch;
  targets: RayTarget[];
  glazing: Mesh;
  skin: Mesh;
  raycaster: Raycaster;
  bvhBytes: number;
}

const place = (x: number, y: number, z: number): Matrix4 => new Matrix4().makeTranslation(x, y, z);

export function buildPickRig(renderer: WebGLRenderer): PickRig {
  const rig = new Rig(renderer, SIZE.width, SIZE.height, { fov: 30, z: 6 });
  const parts = [
    { geometry: boxShape(0.8, 0.8, 0.8), matrix: place(-1.5, 0, 0) },
    { geometry: boxShape(0.8, 0.8, 0.8), matrix: place(-0.5, 0, 0) },
    { geometry: boxShape(0.8, 0.8, 0.8), matrix: place(0.5, 0, 0) },
    { geometry: boxShape(3.6, 1, 0.2), matrix: place(-0.5, 0, -1.5) },
  ];
  const batch = new PartBatch(
    A,
    parts,
    new MeshBasicMaterial({ color: rgb(BODY), toneMapped: false }),
  );
  assignOpaque(batch.mesh, true);
  rig.scene.add(batch.mesh);
  const glazing = addLayer(rig, {
    name: 'glazing',
    index: 0,
    alpha: 0.3,
    color: BLUE,
    geometry: boxShape(0.8, 1.2, 0.02),
    at: new Vector3(0.7, 0, 1),
  }).mesh;
  const skin = addLayer(rig, {
    name: 'skin',
    index: 1,
    alpha: 0.3,
    color: RED,
    geometry: boxShape(1, 1, 0.02),
    at: new Vector3(-1.5, 0, 1),
  }).mesh;
  skin.visible = false;
  rig.scene.updateMatrixWorld(true);
  let bvhBytes = buildBvh(batch.mesh);
  bvhBytes += buildBvh(glazing) + buildBvh(skin);
  const targets: RayTarget[] = [
    {
      object: batch.mesh,
      ghost: false,
      partOf: (hit) => (hit.batchId === undefined ? undefined : batch.idOf(hit.batchId)),
    },
    { object: glazing, ghost: true, partOf: () => 100 },
    { object: skin, ghost: true, partOf: () => 101 },
  ];
  return { rig, batch, targets, glazing, skin, raycaster: new Raycaster(), bvhBytes };
}

/** What the two methods answer at a screen point of the rig. */
export function pickBoth(
  pick: PickRig,
  x: number,
  y: number,
  section: SectionCut | null,
): { ray: number; pass: number } {
  const { rig } = pick;
  const ndc = new Vector2((x / rig.width) * 2 - 1, -((y / rig.height) * 2 - 1));
  const hit = rayPick(pick.raycaster, ndc, rig.camera, pick.targets, section?.plane ?? null);
  return { ray: hit?.partId ?? 0, pass: rig.pipeline.ids.idAt(ndc.x, ndc.y) };
}

function pickCheck(
  pick: PickRig,
  name: string,
  world: Vector3,
  expected: number,
  section: SectionCut | null = null,
): CheckResult {
  const [x, y] = pick.rig.project(world);
  const got = pickBoth(pick, x, y, section);
  return {
    name,
    x: Math.round(x),
    y: Math.round(y),
    expected: `узел ${String(expected)} обоими способами`,
    got: `луч ${String(got.ray)}, проход ${String(got.pass)}`,
    ok: got.ray === expected && got.pass === expected,
  };
}

/**
 * Walks outward from a point inside the part to the first light contour pixel, then expects the
 * contour of the plan (section 7.4): light, light, dark, then no contour.
 */
export function contourRun(
  rig: Rig,
  name: string,
  startX: number,
  y: number,
  step: 1 | -1,
): CheckResult {
  let x = startX;
  while (!near(rig.pixel(x, y), LIGHT_CONTOUR, 8) && Math.abs(x - startX) < rig.width) x += step;
  const run = [0, 1, 2, 3].map((i) => rig.pixel(x + step * i, y));
  const [first, second, third, fourth] = run as [Rgb, Rgb, Rgb, Rgb];
  const ok =
    near(first, LIGHT_CONTOUR, 8) &&
    near(second, LIGHT_CONTOUR, 8) &&
    near(third, DARK_CONTOUR, 8) &&
    !near(fourth, LIGHT_CONTOUR, 20) &&
    !near(fourth, DARK_CONTOUR, 12);
  return {
    name,
    x,
    y,
    expected: 'светлая линия 2 px, тёмная кайма 1 px',
    got: run.map(text).join(' '),
    ok,
  };
}

/** Rows of the batch: visibility, highlight, identifier, outline; hidden part; the picking rules. */
export function pickRows(renderer: WebGLRenderer): Row[] {
  const pick = buildPickRig(renderer);
  const { rig, batch } = pick;
  const at = (x: number, y = 0): Vector3 => new Vector3(x, y, 0);
  batch.setHighlight(C, HIGHLIGHT);
  rig.pipeline.outline.setSelection([
    { geometry: boxShape(0.8, 0.8, 0.8), world: () => place(0.5, 0, 0) },
  ]);
  rig.render({ ids: true });
  const [cx, cy] = rig.project(at(0.2));
  const batchChecks = [
    colorCheck(rig, 'узел A виден', at(-1.5), BODY, 'цвет тела'),
    colorCheck(rig, 'узел C с цветом подсветки', at(0.2), HIGHLIGHTED, 'тело с подсветкой'),
    pickCheck(pick, 'идентификатор узла A', at(-1.5), A),
    pickCheck(pick, 'идентификатор узла C', at(0.2), C),
    contourRun(rig, 'контур выбранного узла C слева', cx, cy, -1),
  ];
  batch.setVisible(B, false);
  rig.render({ ids: true });
  const hiddenChecks = [
    colorCheck(rig, 'на месте скрытого B виден D', at(-0.5), BODY, 'узел за скрытым'),
    pickCheck(pick, 'щелчок по скрытому B выбирает D за ним', at(-0.5), D),
  ];
  batch.setVisible(D, false);
  rig.render({ ids: true });
  const [bx, by] = rig.project(at(-0.5));
  const nothing = pickBoth(pick, bx, by, null);
  hiddenChecks.push({
    name: 'D тоже скрыт: щелчок ничего не выбирает',
    x: Math.round(bx),
    y: Math.round(by),
    expected: 'ничего (0) обоими способами',
    got: `луч ${String(nothing.ray)}, проход ${String(nothing.pass)}`,
    ok: nothing.ray === 0 && nothing.pass === 0,
  });
  batch.setVisible(B, true);
  batch.setVisible(D, true);
  const ruleChecks = ruleChecksOf(pick, at);
  pick.rig.dispose();
  return [
    rowFrom(
      'batch-parts',
      'Пакет: видимость, подсветка, идентификатор и контур выбранного узла',
      batchChecks,
    ),
    rowFrom(
      'hidden-part',
      'Скрытый узел: ни луч, ни проход идентификаторов его не выбирают',
      hiddenChecks,
    ),
    rowFrom(
      'pick-rules',
      'Выбор: остекление и слой на временной прозрачности пропускают щелчок, отсечённая часть не выбирается',
      ruleChecks,
    ),
  ];
}

function ruleChecksOf(pick: PickRig, at: (x: number, y?: number) => Vector3): CheckResult[] {
  const { rig } = pick;
  rig.render({ ids: true });
  const checks = [pickCheck(pick, 'щелчок сквозь остекление выбирает узел C', at(0.7), C)];
  pick.skin.visible = true;
  rig.render({ ids: true });
  checks.push(
    pickCheck(pick, 'слой на временной прозрачности над A пропускает щелчок', at(-1.5), A),
  );
  pick.skin.visible = false;
  const section = new SectionCut(0xff00ff);
  section.setPlane(new Vector3(0, 0, -1), -0.75);
  rig.pipeline.section = section;
  rig.render({ ids: true });
  checks.push(
    pickCheck(
      pick,
      'часть A, отсечённая плоскостью, не выбирается: выбран D за ней',
      at(-1.5),
      D,
      section,
    ),
  );
  checks.push(
    pickCheck(
      pick,
      'часть C, отсечённая плоскостью, не выбирается: выбран D за ней',
      at(0.2),
      D,
      section,
    ),
  );
  rig.pipeline.section = null;
  return checks;
}
