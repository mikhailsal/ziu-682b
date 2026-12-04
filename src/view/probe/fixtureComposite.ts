// The composite case of ENG 18: two overlapping translucent layers, a section cut, moving inner
// parts and a selected part with an outline; then a change of the window size and a lost and
// restored context. The same named points are checked in every phase.
//
// Scene (units are metres; the plane z = 0 keeps z <= 0; the camera is at z = 6):
//   E  equipment, a closed box, cut by the plane: cap expected
//   A  translucent layer, near shell behind the plane; B  translucent layer, far shell, they overlap
//   S  selected part (a batch instance), closed, cut by the plane, outlined
//   M  a bar turning about a pivot inside layer A (a separate object)
import { Group, Matrix4, MeshBasicMaterial, Vector3 } from 'three';
import type { WebGLRenderer } from 'three';
import { PartBatch } from '../render/batch';
import { assignOpaque } from '../render/layers';
import { SectionCut } from '../render/section';
import { boxShape } from './geometry';
import {
  addLayer,
  BACKGROUND,
  BLUE,
  blend,
  BODY,
  capCheck,
  colorCheck,
  EQUIPMENT,
  RED,
  Rig,
  rgb,
} from './kit';
import type { CheckResult, Rgb } from './kit';
import { contourRun } from './fixturesPick';
import { rowFrom } from './table';
import type { Row } from './table';

const YELLOW: Rgb = [240, 200, 40];
const PIVOT = new Vector3(-1.35, 0, -0.6);

interface Composite {
  rig: Rig;
  arm: Group;
}

function build(renderer: WebGLRenderer, width: number, height: number): Composite {
  const rig = new Rig(renderer, width, height, { fov: 30, z: 6 });
  const section = new SectionCut(0xff00ff);
  section.setPlane(new Vector3(0, 0, -1), 0);
  rig.pipeline.section = section;
  rig.addBody(boxShape(1.2, 1.2, 2), EQUIPMENT, new Vector3(0, 0, 0));
  const selected = boxShape(0.4, 0.8, 1);
  const place = new Matrix4().makeTranslation(1, 0, 0);
  const batch = new PartBatch(
    10,
    [{ geometry: selected, matrix: place }],
    new MeshBasicMaterial({ color: rgb(BODY), toneMapped: false }),
  );
  assignOpaque(batch.mesh, true);
  rig.scene.add(batch.mesh);
  rig.pipeline.outline.setSelection([{ geometry: selected, world: () => place }]);
  addLayer(rig, {
    name: 'A',
    index: 0,
    alpha: 0.4,
    color: RED,
    geometry: boxShape(1.8, 2, 1.8),
    at: new Vector3(-0.7, 0, -1.1),
  });
  addLayer(rig, {
    name: 'B',
    index: 1,
    alpha: 0.5,
    color: BLUE,
    geometry: boxShape(1.8, 2, 2),
    at: new Vector3(0.7, 0, -2),
  });
  const arm = new Group();
  arm.position.copy(PIVOT);
  const bar = rig.addBody(
    boxShape(0.5, 0.1, 0.1).translate(0.25, 0, 0),
    YELLOW,
    new Vector3(),
    false,
  );
  rig.scene.remove(bar);
  arm.add(bar);
  rig.scene.add(arm);
  return { rig, arm };
}

const tip = (angle: number, along = 0.35): Vector3 =>
  PIVOT.clone().add(new Vector3(Math.cos(angle) * along, Math.sin(angle) * along, 0));

/** The named points of one phase; the arm stands at `angle`. */
function pointsOf({ rig }: Composite, angle: number, phase: string): CheckResult[] {
  const at = (x: number, y: number): Vector3 => new Vector3(x, y, 0);
  const [sx, sy] = rig.project(at(1, 0));
  const named = (check: CheckResult): CheckResult => ({
    ...check,
    name: `${phase}: ${check.name}`,
  });
  const other = angle === 0 ? Math.PI / 2 : 0;
  return [
    capCheck(rig, 'закрытие среза оборудования E', at(0.3, 0.3), true),
    colorCheck(rig, 'слой A над фоном', at(-1, 0.7), blend(RED, 0.4, BACKGROUND), 'A над фоном'),
    colorCheck(
      rig,
      'A и B перекрываются: A над B над фоном',
      at(0, 0.8),
      blend(RED, 0.4, blend(BLUE, 0.5, BACKGROUND)),
      'A над B',
    ),
    colorCheck(rig, 'слой B над фоном', at(1, -0.8), blend(BLUE, 0.5, BACKGROUND), 'B над фоном'),
    capCheck(rig, 'закрытие среза выбранного узла S', at(1, 0), true),
    capCheck(rig, 'вне тел: без закрытия', at(-1, -0.8), false),
    colorCheck(
      rig,
      'движущаяся деталь на новом месте',
      tip(angle),
      blend(RED, 0.4, YELLOW),
      'деталь под слоем A',
    ),
    colorCheck(
      rig,
      'на прежнем месте детали её нет',
      tip(other),
      blend(RED, 0.4, BACKGROUND),
      'A над фоном',
    ),
    contourRun(rig, 'контур выбранного узла слева', sx, sy, -1),
  ].map(named);
}

function setAngle(composite: Composite, angle: number): void {
  composite.arm.rotation.z = angle;
}

function lostAndRestored(renderer: WebGLRenderer): Promise<boolean> {
  const extension = renderer.getContext().getExtension('WEBGL_lose_context');
  if (extension === null) return Promise.resolve(false);
  const canvas = renderer.domElement;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolve(false);
    }, 8000);
    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        clearTimeout(timer);
        resolve(true);
      },
      { once: true },
    );
    canvas.addEventListener(
      'webglcontextlost',
      () => {
        setTimeout(() => {
          extension.restoreContext();
        }, 50);
      },
      { once: true },
    );
    extension.loseContext();
  });
}

/** Rows for the combination of cut, translucent layer and selected part, and for the composite case. */
export async function compositeRows(renderer: WebGLRenderer): Promise<Row[]> {
  const composite = build(renderer, 320, 240);
  const { rig } = composite;
  rig.render();
  const first = pointsOf(composite, 0, 'начало');
  const combo = first.filter((check) =>
    /E$|S$|слой A над фоном|слой B|вне тел|контур/.test(check.name),
  );
  setAngle(composite, Math.PI / 2);
  rig.render();
  const moved = pointsOf(composite, Math.PI / 2, 'деталь повёрнута');
  rig.resize(400, 300);
  rig.render();
  const resized = pointsOf(composite, Math.PI / 2, 'после смены размера окна 320x240 на 400x300');
  const restored = await lostAndRestored(renderer);
  rig.render();
  const after = pointsOf(composite, Math.PI / 2, 'после потери и восстановления контекста');
  rig.dispose();
  const contextNote: CheckResult = {
    name: 'контекст потерян и возвращён',
    x: -1,
    y: -1,
    expected: 'событие webglcontextrestored',
    got: restored ? 'получено' : 'не получено',
    ok: restored,
  };
  return [
    rowFrom(
      'cut-translucent-selected',
      'Разрез, прозрачный слой над оборудованием и выбранный узел с контуром',
      combo,
    ),
    rowFrom(
      'composite',
      'Составной случай: два перекрывающихся прозрачных слоя, разрез, движущаяся деталь, выбранный узел с контуром, смена размера окна, потеря и восстановление контекста',
      [...first, ...moved, ...resized, contextNote, ...after],
    ),
  ];
}
