// Fixtures of the translucent layer over equipment and of the shadows on a batch.
import { AmbientLight, DirectionalLight, Matrix4, MeshLambertMaterial, Vector3 } from 'three';
import type { WebGLRenderer } from 'three';
import { assignOpaque, lightEverywhere } from '../render/layers';
import { PartBatch } from '../render/batch';
import { boxShape } from './geometry';
import { addLayer, BACKGROUND, blend, BODY, colorCheck, EQUIPMENT, RED, Rig, rgb } from './kit';
import type { CheckResult } from './kit';
import { rowFrom } from './table';
import type { Row } from './table';

const SIZE = { width: 320, height: 240 };

/** A translucent shell over equipment: one blend, equipment stays visible behind it. */
export function translucentRow(renderer: WebGLRenderer): Row {
  const rig = new Rig(renderer, SIZE.width, SIZE.height, { fov: 30, z: 5 });
  rig.addBody(boxShape(1, 1, 1), EQUIPMENT, new Vector3(-0.5, 0, 0), false);
  addLayer(rig, {
    name: 'shell',
    index: 0,
    alpha: 0.4,
    color: RED,
    geometry: boxShape(1.5, 1.6, 1.6),
    at: new Vector3(0.45, 0, 0),
  });
  rig.render();
  const at = (x: number, y: number): Vector3 => new Vector3(x, y, 0);
  const checks: CheckResult[] = [
    colorCheck(rig, 'оборудование вне слоя', at(-0.7, 0), EQUIPMENT, 'цвет оборудования'),
    colorCheck(
      rig,
      'оборудование за слоем',
      at(-0.15, 0),
      blend(RED, 0.4, EQUIPMENT),
      'слой над оборудованием',
    ),
    colorCheck(
      rig,
      'слой над фоном (одно смешивание, а не два)',
      at(0.8, 0),
      blend(RED, 0.4, BACKGROUND),
      'слой над фоном',
    ),
    colorCheck(rig, 'фон', at(-1.6, 0.7), BACKGROUND, 'фон'),
  ];
  rig.dispose();
  return rowFrom(
    'translucent-over-equipment',
    'Прозрачный слой над оборудованием: предварительная глубина, одно смешивание, узлы за слоем видны',
    checks,
  );
}

/** A caster and a ground in one batch; the ground in the shadow is darker than the lit ground. */
export function shadowRow(renderer: WebGLRenderer): Row {
  renderer.shadowMap.enabled = true;
  const rig = new Rig(renderer, SIZE.width, SIZE.height, { fov: 40, z: 6 });
  rig.camera.position.set(0, 3.5, 4.5);
  rig.camera.lookAt(0, -0.3, 0);
  rig.camera.updateMatrixWorld();
  const ground = boxShape(8, 0.02, 8);
  const caster = boxShape(0.6, 0.6, 0.6);
  const batch = new PartBatch(
    1,
    [
      { geometry: ground, matrix: new Matrix4().makeTranslation(0, -0.5, 0) },
      { geometry: caster, matrix: new Matrix4().makeTranslation(0, -0.1, 0) },
    ],
    new MeshLambertMaterial({ color: rgb(BODY) }),
  );
  batch.mesh.castShadow = true;
  batch.mesh.receiveShadow = true;
  assignOpaque(batch.mesh, false);
  rig.scene.add(batch.mesh);
  const sun = new DirectionalLight(0xffffff, 2.5);
  sun.position.set(2, 4, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  sun.shadow.camera.left = -4;
  sun.shadow.camera.right = 4;
  sun.shadow.camera.top = 4;
  sun.shadow.camera.bottom = -4;
  sun.shadow.camera.far = 12;
  const ambient = new AmbientLight(0xffffff, 0.4);
  for (const light of [sun, ambient]) {
    lightEverywhere(light);
    rig.scene.add(light);
  }
  rig.scene.add(sun.target);
  rig.render({ shadows: true });
  const direction = sun.target.position.clone().sub(sun.position).normalize();
  const centre = new Vector3(0, -0.1, 0);
  const onGround = centre.clone().addScaledVector(direction, (-0.49 - centre.y) / direction.y);
  const [sx, sy] = rig.project(onGround);
  const [lx, ly] = rig.project(new Vector3(2.2, -0.49, 1.5));
  const shadow = rig.pixel(sx, sy);
  const lit = rig.pixel(lx, ly);
  const check: CheckResult = {
    name: 'земля в тени и на свету',
    x: Math.round(sx),
    y: Math.round(sy),
    expected: `в тени темнее, чем на свету (${String(lit[0])}), не больше 0,75`,
    got: `в тени ${String(shadow[0])}, на свету ${String(lit[0])}`,
    ok: lit[0] > 60 && shadow[0] < lit[0] * 0.75,
  };
  rig.dispose();
  renderer.shadowMap.enabled = false;
  return rowFrom('shadows-batch', 'Тени: пакет бросает и принимает тень', [check]);
}
