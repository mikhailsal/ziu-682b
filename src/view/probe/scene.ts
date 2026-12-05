// The synthetic scene of the probe (plan, section 7.5): about 1.2 million triangles at scale 1 in
// static batches by layer and material, thin sheets with thickness, closed pipes, three translucent
// layers, the inner details of all 18 units as separate objects (or merged with a table of ranges),
// a sun with shadows. The shapes are made up; only the counts matter.
import {
  AmbientLight,
  BufferGeometry,
  DirectionalLight,
  Group,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
} from 'three';
import type { Object3D } from 'three';
import { PartBatch } from '../render/batch';
import type { BatchPart } from '../render/batch';
import { assignOpaque, assignTranslucent, lightEverywhere } from '../render/layers';
import { geometryBytes } from '../render/memory';
import { MergedLayer } from '../render/ranges';
import { styleTranslucent } from '../render/translucent';
import type { TranslucentLayer } from '../render/translucent';
import { rgb } from './kit';
import type { Rgb } from './kit';
import { boxShape, closedTube, cylinderShape, sphereShape, triangleCount } from './geometry';
import { seeded, UNITS, ZONES } from './units';
import type { Zone } from './units';

export interface BatchLayer {
  name: string;
  batch: PartBatch;
  capped: boolean;
  translucent: TranslucentLayer | null;
  triangles: number;
  /** Bytes the batch would take if every instance had its own geometry (real parts are mostly unique). */
  uniqueBytes: number;
}

export interface UnitObjects {
  name: string;
  zone: Zone;
  firstId: number;
  separate: Group;
  merged: MergedLayer;
  details: number;
  triangles: number;
  moving: Object3D[];
  /** Geometry of every detail, for the memory estimate. */
  geometries: BufferGeometry[];
}

export interface ProbeScene {
  scene: Scene;
  camera: PerspectiveCamera;
  layers: BatchLayer[];
  units: UnitObjects[];
  sun: DirectionalLight;
  /** 250 small objects far from the vehicle: they cost draw calls only if culling fails. */
  outside: Group;
  /** Triangles of all static geometry and of one representation of the unit details. */
  triangles: number;
  nextId: number;
  setUnitMode: (index: number, mode: 'separate' | 'merged') => void;
  animate: (seconds: number) => void;
}

export const OUTSIDE_OBJECTS = 250;

const count = (base: number, scale: number, least: number): number =>
  Math.max(least, Math.round(base * scale));

type Region = readonly [number, number, number, number, number, number];
const BODY_BOX: Region = [-5.8, 5.8, 0.3, 3.2, -1.2, 1.2];

function placed(random: () => number, region: Region, quarterTurns: boolean): Matrix4 {
  const [x0, x1, y0, y1, z0, z1] = region;
  const at = new Vector3(
    x0 + random() * (x1 - x0),
    y0 + random() * (y1 - y0),
    z0 + random() * (z1 - z0),
  );
  const matrix = new Matrix4().makeTranslation(at.x, at.y, at.z);
  if (quarterTurns) {
    const turn = Math.floor(random() * 3);
    if (turn === 1) matrix.multiply(new Matrix4().makeRotationX(Math.PI / 2));
    if (turn === 2) matrix.multiply(new Matrix4().makeRotationZ(Math.PI / 2));
  }
  return matrix;
}

function pool(
  random: () => number,
  size: number,
  make: (random: () => number) => BufferGeometry,
): BufferGeometry[] {
  return Array.from({ length: size }, () => make(random));
}

function pickShape(shapes: BufferGeometry[], random: () => number): BufferGeometry {
  const shape = shapes[Math.floor(random() * shapes.length)];
  if (shape === undefined) throw new RangeError('empty shape pool');
  return shape;
}

function parts(
  random: () => number,
  n: number,
  shapes: BufferGeometry[],
  region: Region,
  turns: boolean,
): BatchPart[] {
  return Array.from({ length: n }, () => ({
    geometry: pickShape(shapes, random),
    matrix: placed(random, region, turns),
  }));
}

function triangles(list: readonly BatchPart[]): { count: number; uniqueBytes: number } {
  let tris = 0;
  let bytes = 0;
  for (const part of list) {
    tris += triangleCount(part.geometry);
    bytes += geometryBytes(part.geometry);
  }
  return { count: tris, uniqueBytes: bytes };
}

interface LayerSpec {
  name: string;
  color: Rgb;
  parts: BatchPart[];
  capped: boolean;
  alpha?: number;
  rank?: number;
}

function addLayerBatch(root: Scene, spec: LayerSpec, firstId: number, index: number): BatchLayer {
  const material = new MeshLambertMaterial({ color: rgb(spec.color) });
  const batch = new PartBatch(firstId, spec.parts, material);
  const total = triangles(spec.parts);
  let translucent: TranslucentLayer | null = null;
  if (spec.alpha === undefined) {
    assignOpaque(batch.mesh, spec.capped);
    batch.mesh.castShadow = true;
    batch.mesh.receiveShadow = true;
  } else {
    styleTranslucent(material, spec.alpha);
    batch.mesh.sortObjects = false;
    assignTranslucent(batch.mesh, index);
    translucent = {
      name: spec.name,
      index,
      alpha: spec.alpha,
      rank: spec.rank ?? 0,
      center: new Vector3(0, 1.8, 0),
      materials: [material],
    };
  }
  root.add(batch.mesh);
  return {
    name: spec.name,
    batch,
    capped: spec.capped,
    translucent,
    triangles: total.count,
    uniqueBytes: total.uniqueBytes,
  };
}

function detailGeometry(random: () => number, segments: number): BufferGeometry {
  const kind = random();
  const size = 0.03 + random() * 0.08;
  if (kind < 0.45) return cylinderShape(size, 0.08 + random() * 0.25, segments);
  if (kind < 0.75) return sphereShape(size * 1.3, Math.max(6, segments >> 1));
  return boxShape(size * 2, size * 1.5, size * 2.5);
}

function buildUnit(
  spec: (typeof UNITS)[number],
  firstId: number,
  random: () => number,
  segments: number,
): UnitObjects {
  const [x0, x1, y0, y1, z0, z1] = ZONES[spec.zone];
  const centre = new Vector3(
    x0 + random() * (x1 - x0),
    y0 + random() * (y1 - y0),
    z0 + random() * (z1 - z0),
  );
  const separate = new Group();
  const material = new MeshLambertMaterial({ color: rgb([180, 150, 110]) });
  const rangeParts: { id: number; geometry: BufferGeometry }[] = [];
  const moving: Object3D[] = [];
  const geometries: BufferGeometry[] = [];
  let tris = 0;
  for (let i = 0; i < spec.details; i += 1) {
    const geometry = detailGeometry(random, segments);
    const mesh = new Mesh(geometry, material);
    mesh.position.set(
      centre.x + (random() - 0.5) * 0.6,
      centre.y + (random() - 0.5) * 0.4,
      centre.z + (random() - 0.5) * 0.6,
    );
    mesh.userData.pickBase = firstId + i;
    mesh.castShadow = true;
    separate.add(mesh);
    if (i < 8) moving.push(mesh);
    geometries.push(geometry);
    // the merged copy holds the geometry in the unit's frame, where the detail stands
    rangeParts.push({
      id: firstId + i,
      geometry: geometry.clone().translate(mesh.position.x, mesh.position.y, mesh.position.z),
    });
    tris += triangleCount(geometry);
  }
  assignOpaque(separate, true);
  const merged = new MergedLayer(
    rangeParts,
    new MeshLambertMaterial({ color: rgb([180, 150, 110]) }),
  );
  merged.mesh.userData.pickBase = 0;
  merged.mesh.castShadow = true;
  assignOpaque(merged.mesh, true);
  merged.mesh.visible = false;
  return {
    name: spec.name,
    zone: spec.zone,
    firstId,
    separate,
    merged,
    details: spec.details,
    triangles: tris,
    moving,
    geometries,
  };
}

function layerSpecs(random: () => number, scale: number, segments: number): LayerSpec[] {
  return [...opaqueSpecs(random, scale, segments), ...translucentSpecs(random, scale)];
}

function opaqueSpecs(random: () => number, scale: number, segments: number): LayerSpec[] {
  const frameShapes = pool(random, 12, (r) => closedTube(0.04, 0.032, 0.5 + r() * 2, segments));
  const sheetShapes = pool(random, 12, (r) => boxShape(0.3 + r() * 1.2, 0.003, 0.3 + r() * 0.9));
  const chassisShapes = pool(random, 16, (r) =>
    cylinderShape(0.05 + r() * 0.1, 0.2 + r() * 0.6, segments * 2),
  );
  const interiorShapes = pool(random, 16, (r) =>
    cylinderShape(0.03 + r() * 0.07, 0.3 + r() * 0.9, segments + 8),
  );
  return [
    {
      name: 'frame',
      color: [150, 150, 160],
      parts: parts(random, count(1700, scale, 40), frameShapes, BODY_BOX, true),
      capped: true,
    },
    {
      name: 'sheets',
      color: [120, 130, 140],
      parts: parts(
        random,
        count(3000, scale, 40),
        sheetShapes,
        [-5.8, 5.8, 0.9, 0.95, -1.1, 1.1],
        false,
      ),
      capped: true,
    },
    {
      name: 'chassis',
      color: [90, 100, 110],
      parts: parts(random, count(1500, scale, 40), chassisShapes, ZONES.under, true),
      capped: true,
    },
    {
      name: 'interior',
      color: [160, 120, 90],
      parts: parts(
        random,
        count(3200, scale, 40),
        interiorShapes,
        [-5, 3.5, 1.0, 2.4, -1.1, 1.1],
        true,
      ),
      capped: true,
    },
  ];
}

function translucentSpecs(random: () => number, scale: number): LayerSpec[] {
  const skinShapes = pool(random, 6, (r) => boxShape(0.5 + r() * 0.5, 0.4 + r() * 0.3, 0.004));
  return [
    {
      name: 'trim',
      color: [230, 230, 200],
      parts: parts(
        random,
        count(600, scale, 20),
        skinShapes,
        [-5.5, 5.5, 1.0, 2.8, -1.15, 1.15],
        false,
      ),
      capped: false,
      alpha: 0.5,
      rank: 0,
    },
    {
      name: 'skin',
      color: [60, 120, 200],
      parts: parts(
        random,
        count(800, scale, 20),
        skinShapes,
        [-5.8, 5.8, 0.9, 3.2, -1.25, 1.25],
        false,
      ),
      capped: false,
      alpha: 0.35,
      rank: 1,
    },
    {
      name: 'glazing',
      color: [150, 200, 220],
      parts: parts(random, count(60, scale, 6), skinShapes, [-5, 5, 1.6, 2.6, -1.26, 1.26], false),
      capped: false,
      alpha: 0.25,
      rank: 2,
    },
  ];
}

function addLights(scene: Scene, scale: number): DirectionalLight {
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(6, 10, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(scale >= 0.5 ? 2048 : 512, scale >= 0.5 ? 2048 : 512);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 });
  const ambient = new AmbientLight(0xffffff, 0.5);
  for (const light of [sun, ambient]) {
    lightEverywhere(light);
    scene.add(light);
  }
  scene.add(sun.target);
  return sun;
}

function addOutside(scene: Scene): Group {
  const outside = new Group();
  const outsideMaterial = new MeshLambertMaterial({ color: rgb([200, 200, 200]) });
  for (let i = 0; i < OUTSIDE_OBJECTS; i += 1) {
    const mesh = new Mesh(boxShape(0.3, 0.3, 0.3), outsideMaterial);
    mesh.position.set(-18 + (i % 25) * 1.5, -40, Math.floor(i / 25) * 1.5);
    assignOpaque(mesh, false);
    outside.add(mesh);
  }
  scene.add(outside);
  return outside;
}

/**
 * Builds the scene. Scale 1 aims at the 1.2 million triangles of section 7.5; a smaller scale
 * keeps the structure (layers, 18 units, all details) and thins the repeated parts out.
 */
export function buildProbeScene(scale: number): ProbeScene {
  const scene = new Scene();
  const random = seeded(682);
  const layers: BatchLayer[] = [];
  let nextId = 1;
  const segments = scale >= 0.5 ? 24 : 12;
  const specs = layerSpecs(random, scale, segments);
  let translucentIndex = 0;
  for (const spec of specs) {
    const layer = addLayerBatch(scene, spec, nextId, translucentIndex);
    if (layer.translucent !== null) translucentIndex += 1;
    nextId += spec.parts.length;
    layers.push(layer);
  }
  const units = UNITS.map((spec) => {
    const unit = buildUnit(spec, nextId, random, segments);
    nextId += spec.details;
    scene.add(unit.separate, unit.merged.mesh);
    return unit;
  });
  const sun = addLights(scene, scale);
  const outside = addOutside(scene);
  const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 100);
  const total =
    layers.reduce((sum, layer) => sum + layer.triangles, 0) +
    units.reduce((sum, unit) => sum + unit.triangles, 0);
  const result: ProbeScene = {
    scene,
    camera,
    layers,
    units,
    sun,
    outside,
    triangles: total,
    nextId,
    setUnitMode(index, mode) {
      const unit = units[index];
      if (unit === undefined) throw new RangeError(`unit ${String(index)} does not exist`);
      unit.separate.visible = mode === 'separate';
      unit.merged.mesh.visible = mode === 'merged';
    },
    animate(seconds) {
      for (const unit of units) {
        unit.moving.forEach((mesh, i) => {
          mesh.rotation.y = seconds * (1 + i * 0.3);
        });
      }
    },
  };
  units.forEach((_unit, index) => {
    result.setUnitMode(index, 'separate');
  });
  return result;
}
