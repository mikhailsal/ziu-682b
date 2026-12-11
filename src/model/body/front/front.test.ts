// The six parts of the front end (task К.3, part two): every part of the stage is built at every
// level of quality as a closed body, the skin lies on the accepted shell, the glass sits at its
// depth behind it, and the outlines agree with the lines read from the drawing. The last group
// shows that each check notices a part that is out of place.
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
import { maxFaceAngle, openEdges, partTriangles, type Tri } from '../../checks/form';
import { frontOutlineChecks, frontOutlineDeviation } from '../../checks/front';
import { ReferenceSurface } from '../../checks/reference';
import { QUALITY_LEVELS, type BuiltPart, type QualityLevel } from '../../core/builtPart';
import { partBuilders } from '../../registry';
import { buildReferenceShell } from '../shell';
import { FrontSurface } from './surface';

const reference = new ReferenceSurface(buildReferenceShell());
const stage = lookManifest.find((item) => item.stage === 'front');
const STAGE_PARTS = stage?.parts ?? [];
/** The outline whose side view the drawing gives 17–20 mm off its own front view (open question). */
const KNOWN_OFF = 'side-windscreen';
const KNOWN_OFF_LIMIT_MM = 22;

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
  expect(STAGE_PARTS).toHaveLength(6);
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
    const skin = on(tris('body.front-mask'), 'skin-upper', 'skin-lower');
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

  it('тест гладкости: обшивка и стекло без изломов сверх предела уровня', () => {
    const mask = built.get('body.front-mask') ?? build('body.front-mask', quality);
    const glass = built.get('body.windscreen') ?? build('body.windscreen', quality);
    const limit = SMOOTHNESS_LIMIT_DEG[quality];
    expect(worstAngle(mask, 'skin-upper')).toBeLessThanOrEqual(limit);
    expect(worstAngle(mask, 'skin-lower')).toBeLessThanOrEqual(limit);
    expect(worstAngle(glass, 'glass')).toBeLessThanOrEqual(limit);
  });

  it('тест очертаний: узлы сходятся с линиями чертежа в пределах допуска оцифровки', () => {
    const checks = frontOutlineChecks((id) => built.get(id) ?? build(id, quality), quality);
    expect(checks).toHaveLength(11);
    for (const check of checks) {
      const { maxMm } = frontOutlineDeviation(check);
      const limit = check.outline.id === KNOWN_OFF ? KNOWN_OFF_LIMIT_MM : DIGITIZING_TOLERANCE_MM;
      expect(check.points.length, check.outline.id).toBeGreaterThan(8);
      expect(maxMm, check.outline.id).toBeLessThanOrEqual(limit);
    }
  });
});

describe.each(QUALITY_LEVELS)('места узлов лобовой части, уровень качества %s', (quality) => {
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
    const skin = on(shifted, 'skin-upper', 'skin-lower');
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
        KNOWN_OFF_LIMIT_MM,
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
