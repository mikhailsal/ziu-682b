// The seven parts of the front end (task К.3, part two): every part of the stage is built at every
// level of quality as a closed body, the skin lies on the accepted shell, the glass sits at its
// depth behind it and is bent as the data say, and the outlines agree with the lines read from
// the drawing. The last group shows that each check notices a part that is out of place.
import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  catalogById,
  DIGITIZING_TOLERANCE_MM,
  frontEnd,
  frontMarks,
  lookManifest,
  param,
  REFERENCE_TOLERANCE_MM,
  shellForm,
  SMOOTHNESS_LIMIT_DEG,
} from '../../../data/index';
import {
  bend,
  maxFaceAngle,
  openEdges,
  partTriangles,
  sectionCurve,
  type Tri,
} from '../../checks/form';
import { frontOutlineChecks, frontOutlineDeviation } from '../../checks/front';
import { ReferenceSurface } from '../../checks/reference';
import { QUALITY_LEVELS, type BuiltPart, type QualityLevel } from '../../core/builtPart';
import type { Pt } from '../../core/curve';
import type { Vec3 } from '../../core/meshBuilder';
import { partBuilders } from '../../registry';
import { buildBodyShell, buildReferenceShell } from '../shell';
import { FrontSurface } from './surface';

const reference = new ReferenceSurface(buildReferenceShell());
const stage = lookManifest.find((item) => item.stage === 'front');
const STAGE_PARTS = stage?.parts ?? [];

function build(id: string, quality: QualityLevel): BuiltPart {
  const builder = partBuilders[id];
  if (builder === undefined) throw new Error(`no builder for ${id}`);
  return builder(quality);
}

const on = (tris: readonly Tri[], ...surfaces: string[]): Tri[] =>
  tris.filter((tri) => surfaces.includes(tri.surface));

function farthest(tris: readonly Tri[]): number {
  return Math.max(...tris.flatMap((tri) => tri.points.map((point) => reference.distanceMm(point))));
}

function nearest(tris: readonly Tri[]): number {
  return Math.min(...tris.flatMap((tri) => tri.points.map((point) => reference.distanceMm(point))));
}

function span(tris: readonly Tri[], axis: 0 | 1 | 2): [number, number] {
  const values = tris.flatMap((tri) => tri.points.map((point) => point[axis]));
  return [Math.min(...values), Math.max(...values)];
}

/** The second coordinate of a line at a value of the first, between its two nearest points. */
function valueAt(points: readonly Pt[], at: number): number {
  const sorted = [...points].sort((a, b) => a[0] - b[0]);
  const next = Math.max(
    1,
    sorted.findIndex(([first]) => first >= at),
  );
  const [[x0, y0], [x1, y1]] = [sorted[next - 1] ?? [0, 0], sorted[next] ?? [0, 0]];
  return y0 + ((at - x0) * (y1 - y0)) / (x1 - x0);
}

/** The height of a surface over a point of the plan, by its faces; nothing where none is over it. */
function heightOver(faces: readonly Tri[], x: number, z: number): number | undefined {
  let best: number | undefined;
  for (const { points } of faces) {
    const [a, b, c] = points;
    const area = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / area;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / area;
    if (!(u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9)) continue;
    const y = u * a[1] + v * b[1] + (1 - u - v) * c[1];
    best = best === undefined ? y : Math.max(best, y);
  }
  return best;
}

/** Points along the three edges of every face, twenty to an edge. */
function alongEdges(faces: readonly Tri[]): Vec3[] {
  const shares = Array.from({ length: 21 }, (_, k) => k / 20);
  return faces.flatMap(({ points: [a, b, c] }) =>
    [
      [a, b],
      [b, c],
      [c, a],
    ].flatMap(([from = a, to = a]) =>
      shares.map((t): Vec3 => [
        from[0] + t * (to[0] - from[0]),
        from[1] + t * (to[1] - from[1]),
        from[2] + t * (to[2] - from[2]),
      ]),
    ),
  );
}

/** The same part moved along the body: what a check must notice. */
function moved(part: BuiltPart, mm: number): BuiltPart {
  const shift = new Matrix4().makeTranslation(mm / 1000, 0, 0);
  return { ...part, fixed: part.fixed.map((piece) => ({ ...piece, matrix: shift })) };
}

function worstAngle(part: BuiltPart, surface: string): number {
  const pieces = part.fixed.filter((piece) => piece.surface === surface);
  return Math.max(...pieces.map((piece) => maxFaceAngle(piece.geometry).deg));
}

it('у каждого узла стадии «отделка лобовой части» есть модуль и запись каталога', () => {
  expect(STAGE_PARTS).toHaveLength(7);
  for (const id of STAGE_PARTS) {
    const record = catalogById.get(id);
    expect(partBuilders[id], id).toBeDefined();
    expect(build(id, 'mobile').layer, id).toBe(record?.layer);
    expect(build(id, 'mobile').id).toBe(id);
  }
});

describe.each(QUALITY_LEVELS)('лобовая часть, уровень качества %s', (quality) => {
  const built = new Map(STAGE_PARTS.map((id) => [id, build(id, quality)]));
  const tris = (id: string): Tri[] => partTriangles(built.get(id) ?? build(id, quality));

  it('каждый узел замкнут: у разреза есть что закрыть', () => {
    for (const id of STAGE_PARTS) {
      expect(tris(id).length, id).toBeGreaterThan(100);
      expect(openEdges(tris(id)), id).toBe(0);
    }
  });

  it('тест опорной поверхности: обшивка маски лежит на принятой оболочке', () => {
    const skin = on(tris('body.front-mask'), 'skin-upper', 'skin-lower', 'skin-sill');
    expect(farthest(skin)).toBeLessThanOrEqual(REFERENCE_TOLERANCE_MM[quality]);
    const inner = on(tris('body.front-mask'), 'skin-inner');
    expect(farthest(inner)).toBeLessThanOrEqual(
      frontEnd.mask.sheetMm + REFERENCE_TOLERANCE_MM[quality],
    );
  });

  it('тест опорной поверхности: стекло стоит на своей глубине за оболочкой', () => {
    const { glassInsetMm, glassMm } = frontEnd.windscreen;
    const tolerance = REFERENCE_TOLERANCE_MM[quality];
    const outer = on(tris('body.windscreen'), 'glass');
    expect(nearest(outer)).toBeGreaterThanOrEqual(glassInsetMm - tolerance);
    expect(farthest(outer)).toBeLessThanOrEqual(glassInsetMm + tolerance);
    const inner = on(tris('body.windscreen'), 'glass-inner');
    expect(farthest(inner)).toBeLessThanOrEqual(glassInsetMm + glassMm + tolerance);
  });

  it('стекло гнутое: поперёк проёма оно выгнуто на стрелу из данных', () => {
    const { seal, sealWidthMm } = frontEnd.windscreen;
    const { paneBendMm } = shellForm.frontCap;
    const [from, to] = [seal.z[0] + sealWidthMm, seal.z[1] - sealWidthMm];
    for (const at of [1700, 2000, 2300]) {
      const glass = sectionCurve(tris('body.windscreen'), 'glass', { axis: 'y', at }, 'z', 'x');
      expect(bend(glass, from, to), String(at)).toBeGreaterThan(paneBendMm - 2.5);
      expect(bend(glass, from, to), String(at)).toBeLessThan(paneBendMm + 1);
      // bowed out of the body, not into it: well inside the pane of the door side its middle
      // stands in front of the chord
      const pane = glass.filter(([z]) => z > 0);
      const across = pane.map(([z]) => z);
      const [low, high] = [Math.min(...across) + 20, Math.max(...across) - 20];
      const chord = (valueAt(pane, low) + valueAt(pane, high)) / 2;
      expect(valueAt(pane, (low + high) / 2) - chord, String(at)).toBeGreaterThan(paneBendMm - 4);
    }
  });

  it('тест гладкости: обшивка и стекло без изломов сверх предела уровня', () => {
    const mask = built.get('body.front-mask') ?? build('body.front-mask', quality);
    const glass = built.get('body.windscreen') ?? build('body.windscreen', quality);
    const limit = SMOOTHNESS_LIMIT_DEG[quality];
    expect(worstAngle(mask, 'skin-upper')).toBeLessThanOrEqual(limit);
    expect(worstAngle(mask, 'skin-lower')).toBeLessThanOrEqual(limit);
    expect(worstAngle(mask, 'skin-sill')).toBeLessThanOrEqual(limit);
    expect(worstAngle(glass, 'glass')).toBeLessThanOrEqual(limit);
  });

  it('тест очертаний: узлы сходятся с линиями чертежа в пределах допуска оцифровки', () => {
    const checks = frontOutlineChecks((id) => built.get(id) ?? build(id, quality), quality);
    expect(checks).toHaveLength(11);
    for (const check of checks) {
      const { maxMm } = frontOutlineDeviation(check);
      expect(check.points.length, check.outline.id).toBeGreaterThan(8);
      expect(maxMm, check.outline.id).toBeLessThanOrEqual(DIGITIZING_TOLERANCE_MM);
    }
  });
});

describe.each(QUALITY_LEVELS)('фонари и буксирные крюки, уровень качества %s', (quality) => {
  const built = new Map(STAGE_PARTS.map((id) => [id, build(id, quality)]));
  const tris = (id: string): Tri[] => partTriangles(built.get(id) ?? build(id, quality));

  it('фонари стоят на своих местах: подфарники под фарами, габаритные у углов крыши, повторители на бортах', () => {
    const { side, marker, repeater } = frontEnd.lamps;
    const rims = on(tris('body.marker-lamps'), 'rim').filter((tri) =>
      tri.points.every((point) => point[2] > 0),
    );
    // the same lamps stand on the other side
    const bothSides = on(tris('body.marker-lamps'), 'rim');
    expect(bothSides).toHaveLength(2 * rims.length);
    expect(span(bothSides, 2)[0]).toBeCloseTo(-span(bothSides, 2)[1], 3);
    const between = ([from, to]: readonly [number, number]): Tri[] =>
      rims.filter((tri) => tri.points.every((point) => point[1] > from - 8 && point[1] < to + 8));
    for (const box of [side, marker]) {
      const lamp = between(box.y);
      const [z0, z1] = span(lamp, 2);
      const [y0, y1] = span(lamp, 1);
      // the wall under a lamp is not square to the view, so its width is seen a little short
      expect(Math.abs((z0 + z1) / 2 - (box.z[0] + box.z[1]) / 2)).toBeLessThanOrEqual(6);
      expect(Math.abs(z1 - z0 - (box.z[1] - box.z[0]))).toBeLessThanOrEqual(6);
      expect(Math.abs(y0 - box.y[0]) + Math.abs(y1 - box.y[1])).toBeLessThanOrEqual(6);
    }
    // the repeater lies on the side wall behind the cap, its lens out of the wall
    const onSide = between(repeater.y);
    const [x0, x1] = span(onSide, 0);
    expect(x0).toBeCloseTo(repeater.x[0], 0);
    expect(x1).toBeCloseTo(repeater.x[1], 0);
    expect(x1).toBeLessThan(shellForm.front.xMm - shellForm.capSeamMm);
    const halfWidth = shellForm.wall.halfWidthMm;
    expect(span(onSide, 2)[1]).toBeGreaterThan(halfWidth + repeater.proudMm - 12);
    expect(span(onSide, 2)[1]).toBeLessThan(halfWidth + repeater.proudMm + 1);
    // every lens stands out of the shell, none is sunk into it
    const lenses = on(tris('body.marker-lamps'), 'lens');
    expect(lenses.length).toBeGreaterThan(0);
    expect(nearest(lenses)).toBeGreaterThan(2);
  });

  it('буксирные крюки висят под бампером на своих местах', () => {
    const { tow, bottomMm } = frontEnd.bumper;
    const hooks = on(tris('body.bumper-front'), 'tow');
    const [y0] = span(hooks, 1);
    expect(y0).toBeCloseTo(tow.centre[1] - tow.eyeMm / 2, 0);
    expect(y0).toBeLessThan(bottomMm - tow.eyeMm);
    const [z0, z1] = span(hooks, 2);
    expect(z1).toBeCloseTo(tow.zMm + tow.eyeMm / 2, 0);
    expect(z0).toBeCloseTo(-z1, 3);
    const [x0, x1] = span(hooks, 0);
    expect(x1 - x0).toBeCloseTo(tow.thickMm, 3);
    expect((x0 + x1) / 2).toBeCloseTo(tow.centre[0], 3);
  });
});

describe.each(QUALITY_LEVELS)('стык с оболочкой, уровень качества %s', (quality) => {
  it('короб маршрутного указателя за кромкой крыши лежит под крышей оболочки своего уровня', () => {
    const box = on(partTriangles(build('body.route-indicators', quality)), 'housing');
    const back = span(box, 0)[0];
    const roof = on(partTriangles(buildBodyShell(quality)), 'roof', 'front').filter((tri) =>
      tri.points.some((point) => point[0] > back - 200),
    );
    // the box ends 25 mm behind the place where the roof begins; its top is what could show
    const hidden = alongEdges(box).filter(
      ([x, y]) => x <= back + 25 && y > frontEnd.route.housingShoulderMm,
    );
    expect(hidden.length).toBeGreaterThan(100);
    // the roof is over every such point: a point with no roof over it would say nothing
    const over = hidden.map(([x, y, z]) => y - (heightOver(roof, x, z) ?? NaN));
    expect(over.filter(Number.isNaN)).toHaveLength(0);
    expect(Math.max(...over)).toBeLessThan(-1);
  });
});

describe.each(QUALITY_LEVELS)('фары, бампер и зеркала, уровень качества %s', (quality) => {
  const built = new Map(STAGE_PARTS.map((id) => [id, build(id, quality)]));
  const tris = (id: string): Tri[] => partTriangles(built.get(id) ?? build(id, quality));

  it('фары стоят по чертежу, ободок и рассеиватель своих диаметров', () => {
    const { centre, bezelDiameter } = frontMarks.headlamp;
    const door = (tri: Tri): boolean => tri.points.every((point) => point[2] > 0);
    const rim = on(tris('body.headlamps'), 'rim').filter(door);
    const [z0, z1] = span(rim, 2);
    const [y0, y1] = span(rim, 1);
    expect((z0 + z1) / 2).toBeCloseTo(centre[0], 0);
    expect((y0 + y1) / 2).toBeCloseTo(centre[1], 0);
    // a round part has a vertex on the vertical through its axis at every level of quality
    expect(Math.abs(y1 - y0 - bezelDiameter)).toBeLessThanOrEqual(2);
    const lens = on(tris('body.headlamps'), 'lens').filter(door);
    const [l0, l1] = span(lens, 1);
    expect(Math.abs(l1 - l0 - frontEnd.headlamp.lensMm)).toBeLessThanOrEqual(2);
    // the lamp stands on the floor of its recess, behind the skin and in front of the floor
    const floor = Math.min(...on(tris('body.front-mask'), 'recess').map((tri) => tri.points[0][0]));
    expect(span(on(tris('body.headlamps'), 'rim'), 0)[0]).toBeCloseTo(floor, 0);
  });

  it('габариты: бампер впереди стенки на свой вылет, зеркала по ширине книги', () => {
    const bumper = on(tris('body.bumper-front'), 'trough');
    const front = shellForm.front.xMm;
    expect(span(bumper, 0)[1]).toBeCloseTo(front + frontEnd.bumper.reachMm, 0);
    expect(Math.abs(span(bumper, 0)[0] - frontEnd.bumper.endXMm)).toBeLessThanOrEqual(1.5);
    expect(span(bumper, 1)[0]).toBeCloseTo(frontEnd.bumper.bottomMm, 2);
    expect(span(bumper, 1)[1]).toBeCloseTo(frontEnd.bumper.topMm, 2);
    const [left, right] = span(tris('body.mirrors'), 2);
    expect(right - left).toBeCloseTo(param('body.width-mirrors').value, 0);
    // the skin of the mask ends above the bumper
    const skin = on(tris('body.front-mask'), 'skin-lower').filter((tri) =>
      tri.points.every((point) => Math.abs(point[2]) < 1000),
    );
    expect(span(skin, 1)[0]).toBeCloseTo(frontEnd.mask.bottomMm, 1);
  });
});

describe('поверхность лобовой части', () => {
  const surface = new FrontSurface();

  it('идёт по принятой оболочке от оси до шва колпака', () => {
    let far = 0;
    for (let run = -surface.halfSpan; run <= surface.halfSpan; run += 37) {
      for (let y = surface.bottom(run); y <= surface.wallTop(run); y += 53) {
        far = Math.max(far, reference.distanceMm(surface.wall(run, y)));
      }
      for (const share of [0, 0.3, 0.7, 1]) {
        far = Math.max(far, reference.distanceMm(surface.crown(run, share)));
      }
    }
    expect(far).toBeLessThanOrEqual(0.6);
    expect(surface.plan(surface.halfSpan)).toEqual([
      shellForm.front.xMm - shellForm.capSeamMm,
      shellForm.wall.halfWidthMm,
    ]);
  });

  it('нормаль смотрит наружу, а место по ширине находится обратно', () => {
    expect(surface.normal(0, 1000)[0]).toBeCloseTo(1, 6);
    expect(surface.normal(1200, 1000)[2]).toBeGreaterThan(0.3);
    expect(surface.normal(-1200, 1000)[2]).toBeLessThan(-0.3);
    for (const z of [-1222, -600, 19, 778.5, 1240]) {
      expect(surface.plan(Math.abs(surface.runAt(z)))[1]).toBeCloseTo(Math.abs(z), 3);
      expect(Math.sign(surface.runAt(z))).toBe(Math.sign(z));
    }
  });
});

describe('проверки лобовой части замечают нарушение', () => {
  const quality = 'medium';

  it('обшивка, сдвинутая на 5 мм, уходит с опорной поверхности', () => {
    const shifted = partTriangles(moved(build('body.front-mask', quality), 5));
    const skin = on(shifted, 'skin-upper', 'skin-lower', 'skin-sill');
    expect(farthest(skin)).toBeGreaterThan(REFERENCE_TOLERANCE_MM[quality]);
  });

  it('стекло, вынесенное вровень с обшивкой, не стоит на своей глубине', () => {
    const inset = frontEnd.windscreen.glassInsetMm;
    const shifted = partTriangles(moved(build('body.windscreen', quality), inset));
    expect(nearest(on(shifted, 'glass'))).toBeLessThan(inset - REFERENCE_TOLERANCE_MM[quality]);
  });

  it('узел, сдвинутый на 40 мм, расходится с линиями чертежа', () => {
    const shifted = (id: string): BuiltPart => moved(build(id, quality), 40);
    const side = frontOutlineChecks(shifted, quality).filter(
      (check) => check.outline.view === 'side-right',
    );
    expect(side).toHaveLength(3);
    for (const check of side) {
      expect(frontOutlineDeviation(check).maxMm, check.outline.id).toBeGreaterThan(
        DIGITIZING_TOLERANCE_MM,
      );
    }
  });

  it('узел без одной грани не замкнут', () => {
    const part = build('body.headlamps', quality);
    const [first] = part.fixed;
    if (first === undefined) throw new Error('a part without geometry');
    const geometry = first.geometry.clone();
    geometry.setIndex([...(geometry.getIndex()?.array ?? [])].slice(3));
    const holed = { ...part, fixed: [{ ...first, geometry }, ...part.fixed.slice(1)] };
    expect(openEdges(partTriangles(holed))).toBeGreaterThan(0);
  });
});
