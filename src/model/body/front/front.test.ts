// The eight parts of the front end (task К.3, part two): every part of the stage is built at every
// level of quality as a closed body, the skin lies on the revised shell, the glass sits at its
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
  extent,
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
import { buildBodyShell, buildFrontBackdrop, buildReferenceShell } from '../shell';
import { FrontLayout, ring } from './layout';
import { recessOpening, skinFace, skinGrid } from './mask';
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
  expect(STAGE_PARTS).toHaveLength(8);
  expect(STAGE_PARTS).toContain('cab.wipers');
  for (const id of STAGE_PARTS) {
    const record = catalogById.get(id);
    expect(partBuilders[id], id).toBeDefined();
    expect(build(id, 'mobile').layer, id).toBe(record?.layer);
    expect(build(id, 'mobile').id).toBe(id);
  }
});

it('мобильная лобовая часть укладывается в бюджет геометрии', () => {
  const parts = STAGE_PARTS.map((id) => build(id, 'mobile'));
  const triangles = parts.reduce((total, part) => total + partTriangles(part).length, 0);
  expect(triangles).toBeLessThan(12000);
});

it('обшивка плавно подходит к нижней кромке гнутых стёкол', () => {
  const cap = new FrontSurface();
  const [start, end] = shellForm.frontCap.glazingTransition;
  for (const z of [0, 600, 1000, 1200]) {
    const run = cap.runAt(z);
    const x = (y: number) => cap.wall(run, y)[0];
    // No horizontal step at the old sill height or at either end of the transition.
    for (const y of [start, 1467, end]) {
      expect(Math.abs(x(y + 0.01) - x(y - 0.01))).toBeLessThan(0.1);
      expect(Math.abs(x(y + 1) - 2 * x(y) + x(y - 1))).toBeLessThan(0.05);
    }
  }
  const x = (z: number) => cap.wall(cap.runAt(z), end)[0];
  const fall = (from: number) => x(from) - x(from + 300);
  expect(fall(900)).toBeGreaterThan(fall(600));
  expect(fall(600)).toBeGreaterThan(fall(300));
  expect(fall(300)).toBeGreaterThan(fall(0));
  expect(fall(0)).toBeGreaterThan(0);
});

it.each(QUALITY_LEVELS)('верхние углы закругляются под обоими фонарями, уровень %s', (quality) => {
  const skin = partTriangles(build('body.front-mask', quality));
  const cut = sectionCurve(skin, 'skin-upper', { axis: 'y', at: 2561 }, 'z', 'x');
  for (const side of [1, -1]) {
    // The old pressing bowed only 5.7 mm on this 168 mm span. Read the
    // actual skin, independently of the model's analytical section.
    const x = (z: number) => valueAt(cut, side * z);
    const sag = x(1084) - (x(1000) + x(1168)) / 2;
    expect(sag).toBeGreaterThan(8);
    expect(sag).toBeLessThan(10);
    expect(x(1084) - x(1168)).toBeGreaterThan(x(1000) - x(1084));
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

  it('тест опорной поверхности: обшивка маски лежит на поверхности кузова', () => {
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

  it('каждое стекло выпукло поперёк и по высоте проёма', () => {
    const faces = tris('body.windscreen');
    for (const side of [1, -1]) {
      // The glass narrows towards the roof. Trim the lap at the actual ends of each
      // section. The sill dimensions would extrapolate past the edge of the glass.
      for (const [at, sag] of [
        [1700, 63],
        [2000, 66],
        [2300, 61],
      ] as const) {
        const pane = sectionCurve(faces, 'glass', { axis: 'y', at }, 'z', 'x').filter(
          ([z]) => z * side > 0,
        );
        const across = pane.map(([z]) => z);
        const low = Math.min(...across) + 8;
        const high = Math.max(...across) - 8;
        expect(Math.abs(bend(pane, low, high) - sag), String(at)).toBeLessThan(1);
        const chord = (valueAt(pane, low) + valueAt(pane, high)) / 2;
        expect(valueAt(pane, (low + high) / 2) - chord, String(at)).toBeGreaterThan(52);
      }
      const upright = sectionCurve(faces, 'glass', { axis: 'z', at: side * 620 }, 'y', 'x');
      const chord = (valueAt(upright, 1550) + valueAt(upright, 2400)) / 2;
      const rise = valueAt(upright, 1975) - chord;
      expect(rise).toBeGreaterThan(8);
      expect(rise).toBeLessThan(9);
    }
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
      expect(check.points.length, check.outline.id).toBeGreaterThan(8);
      expect(maxMm, check.outline.id).toBeLessThanOrEqual(DIGITIZING_TOLERANCE_MM);
    }
  });
});

it.each(QUALITY_LEVELS)('видимая стенка ниши идёт по кривой к ободку, уровень %s', (quality) => {
  const mask = on(partTriangles(build('body.front-mask', quality)), 'recess');
  const {
    centre: [z, y],
    seatXMm,
    seatRadiusMm,
    bezelMm,
  } = frontEnd.headlamp;
  const flat = mask.filter((tri) => tri.points.every(([x]) => Math.abs(x - seatXMm) < 0.002));
  const radii = flat.flatMap(({ points }) =>
    points.map(([, v, u]) => Math.hypot(v - y, Math.abs(u) - z)),
  );
  expect(Math.max(...radii)).toBeCloseTo(seatRadiusMm, 2);
  expect(Math.max(...radii)).toBeLessThan(bezelMm / 2);
  // The old rectangular seat reached 126 mm from the axis and farther into
  // the corners. Sample the exposed metal itself, also on the shallower side.
  const line = sectionCurve(mask, 'recess', { axis: 'y', at: y + 0.01 }, 'z', 'x');
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const rise = (r: number) => valueAt(line, side * (z + end * r)) - seatXMm;
      expect(rise(112)).toBeGreaterThan(0.2);
      expect(rise(128)).toBeGreaterThan(rise(112) + 1);
      expect(rise(144) - rise(128)).toBeGreaterThan(rise(128) - rise(112));
      expect(rise(160)).toBeGreaterThan(rise(144));
    }
  }
});

describe.each(QUALITY_LEVELS)('проёмы маски и указателя, уровень качества %s', (quality) => {
  const tris = (id: string) => partTriangles(build(id, quality));
  it('бока выштамповки выгнуты, кромка ниши впереди посадочного кольца', () => {
    const layout = new FrontLayout(quality);
    const { headlamp } = frontEnd;
    const rim = ring(recessOpening(layout, 1), layout.density.corner).map(skinFace(layout));
    const far = Math.max(...rim.map(([, , z]) => z));
    const corner = rim.filter(([, y]) => y > headlamp.centre[1] + 80);
    const inset = far - Math.max(...corner.map(([, , z]) => z));
    expect(inset).toBeGreaterThan(1);
    expect(inset).toBeLessThan(30);
    const draw = rim.map(([x]) => x - headlamp.seatXMm);
    expect(Math.min(...draw)).toBeGreaterThan(5);
    expect(Math.max(...draw)).toBeGreaterThan(40);
  });

  it('ниша открыта под оптикой обеих фар, сталь остаётся за ободком', () => {
    const {
      centre: [z, y],
      socketRadiusMm,
    } = frontEnd.headlamp;
    const metal = on(tris('body.front-mask'), 'recess', 'recess-back', 'skin-inner', 'skin-lower');
    // Intersect the horizontal section through the lamp centre. No part of a segment may
    // enter the aperture, even when both of its ends are outside on opposite sides.
    const edges = metal.flatMap(({ points }) => {
      const cuts: number[] = [];
      points.forEach(([, ay, az], i) => {
        const b = points[(i + 1) % 3];
        if (b === undefined || ay > y === b[1] > y) return;
        cuts.push(az + ((b[2] - az) * (y - ay)) / (b[1] - ay));
      });
      return cuts.length === 2 ? [[Math.min(...cuts), Math.max(...cuts)] as const] : [];
    });
    for (const axis of [z, -z]) {
      const clear = Math.min(...edges.map(([lo, hi]) => Math.max(lo - axis, axis - hi, 0)));
      expect(clear).toBeGreaterThan(socketRadiusMm - 2);
      expect(clear).toBeLessThan(socketRadiusMm + 1);
    }
  });

  it('нормали внутренней стенки короба не затеняют плоский кант вокруг таблички', () => {
    const box = build('body.route-indicators', quality).fixed.find((p) => p.surface === 'housing');
    if (!box) throw new Error('Missing housing');
    const { geometry } = box;
    const index = geometry.getIndex();
    if (!index) throw new Error('Missing housing index');
    const pos = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const { faceXMm } = frontEnd.route;
    const facing: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const triangle = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      if (triangle.every((v) => Math.abs(pos.getX(v) * 1000 - faceXMm) < 0.001)) {
        for (const v of triangle) facing.push(normal.getX(v));
      }
    }
    expect(facing.length).toBeGreaterThan(0);
    // At the outside of the land the tangent follows the coarser roll on mobile.
    expect(Math.min(...facing)).toBeGreaterThan(quality === 'mobile' ? 0.85 : 0.99);
  });

  it('буквы таблички целиком в световом проёме перед доской и за стеклом', () => {
    const route = tris('body.route-indicators');
    const letters = on(route, 'lettering');
    expect(letters.length).toBeGreaterThan(0);
    const [front, back] = [span(on(route, 'glass'), 0)[0], span(on(route, 'board'), 0)[1]];
    const [base, raised] = span(letters, 0);
    expect(base).toBeLessThanOrEqual(back);
    expect(raised).toBeGreaterThan(back);
    expect(raised).toBeLessThan(front);
    for (const axis of [1, 2] as const) {
      const [low, high] = span(on(route, 'glass'), axis);
      const [start, end] = span(letters, axis);
      expect(start).toBeGreaterThan(low);
      expect(end).toBeLessThan(high);
    }
    expect(on(tris('body.front-mask'), 'badge-type').length).toBeGreaterThan(100);
  });
});

describe.each(QUALITY_LEVELS)('фонари и буксирные крюки, уровень качества %s', (quality) => {
  const built = new Map(STAGE_PARTS.map((id) => [id, build(id, quality)]));
  const tris = (id: string): Tri[] => partTriangles(built.get(id) ?? build(id, quality));

  it.each([1, -1])('размеры фонарей, повторителей и мест крепления на стороне %i', (sign) => {
    const { side, marker, repeater } = frontEnd.lamps;
    const reflect = ([x, y, z]: Vec3): Vec3 => [x, y, z * sign];
    const rims = on(tris('body.marker-lamps'), 'rim', 'marker-rim')
      .filter((tri) => tri.points.every((point) => point[2] * sign > 0))
      .map(({ surface, points: [a, b, c] }): Tri => ({
        surface,
        points: [reflect(a), reflect(b), reflect(c)],
      }));
    // the same lamps stand on the other side
    const bothSides = on(tris('body.marker-lamps'), 'rim', 'marker-rim');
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
    const lenses = on(tris('body.marker-lamps'), 'lens', 'marker-lens');
    expect(lenses.length).toBeGreaterThan(0);
    expect(nearest(lenses)).toBeGreaterThan(2);
  });

  it('буксирные серьги под бампером имеют поперечное отверстие и уходят к лонжеронам', () => {
    const { tow, bottomMm } = frontEnd.bumper;
    const bumper = tris('body.bumper-front');
    const hooks = on(bumper, 'tow');
    const [y0] = span(hooks, 1);
    expect(y0).toBeCloseTo(tow.centre[1] - tow.eyeMm / 2, 0);
    expect(y0).toBeLessThan(bottomMm - tow.eyeMm);
    const [z0, z1] = span(hooks, 2);
    expect(z1).toBeCloseTo(tow.zMm + tow.widthMm / 2, 0);
    expect(z0).toBeCloseTo(-z1, 3);
    const [x0, x1] = span(hooks, 0);
    expect(x1).toBeCloseTo(tow.centre[0] + tow.eyeMm / 2, 2);
    const rails = on(bumper, 'rail');
    expect(x0).toBeGreaterThan(span(rails, 0)[0]);
    expect(x0).toBeLessThan(span(rails, 0)[1]);
    expect(span(hooks, 1)[1]).toBeGreaterThan(span(rails, 1)[0]);
    for (const z of [-tow.zMm, tow.zMm]) {
      const profile = sectionCurve(bumper, 'tow', { axis: 'z', at: z }, 'x', 'y');
      const radii = profile.map(([x, y]) => Math.hypot(x - tow.centre[0], y - tow.centre[1]));
      expect(Math.min(...radii)).toBeGreaterThan(tow.holeMm / 2 - 1);
      expect(Math.min(...radii)).toBeLessThanOrEqual(tow.holeMm / 2);
    }
  });
});

describe.each(QUALITY_LEVELS)('стык с оболочкой, уровень качества %s', (quality) => {
  it('кромка крыши и верхняя кромка обшивки совпадают в каждой точке сетки', () => {
    const layout = new FrontLayout(quality);
    const grid = skinGrid(layout);
    const vertices = (triangles: Tri[]) =>
      new Set(triangles.flatMap((t) => t.points.map((p) => p.join(','))));
    const skin = vertices(on(partTriangles(build('body.front-mask', quality)), 'skin-upper'));
    const roof = vertices(on(partTriangles(buildFrontBackdrop(quality)), 'roof'));
    for (const run of grid.runs) {
      const point = layout.surface
        .crown(run, 1)
        .map((v) => Math.fround(Math.round(v * 1000) / 1e6) * 1000)
        .join(',');
      expect(skin.has(point), point).toBe(true);
      expect(roof.has(point), point).toBe(true);
    }
  });

  it('нижняя кромка короба МУ заходит под обшивку по всей ширине', () => {
    const box = on(partTriangles(build('body.route-indicators', quality)), 'housing');
    const cap = new FrontSurface();
    const { housingBottomMm, housingHalfMm, housingCornerMm } = frontEnd.route;
    for (const z of [0, 300, 500, housingHalfMm - housingCornerMm - 1]) {
      const bottom = sectionCurve(box, 'housing', { axis: 'z', at: z }, 'y', 'x').filter(
        ([y]) => Math.abs(y - housingBottomMm) < 0.1,
      );
      const back = Math.min(...bottom.map(([, x]) => x));
      const lap = cap.wall(...cap.fromFrontView(z, housingBottomMm))[0] - back;
      expect(lap).toBeGreaterThan(2);
      expect(lap).toBeLessThan(14);
    }
  });

  it('боковины короба МУ входят в обшивку без сильного расширения кверху', () => {
    const box = on(partTriangles(build('body.route-indicators', quality)), 'housing');
    const cap = new FrontSurface();
    const { housingHalfMm, faceXMm, lipRadiusMm } = frontEnd.route;
    for (const z of [-housingHalfMm, housingHalfMm]) {
      const side = box.filter((t) => t.points.every((p) => Math.abs(p[2] - z) < 0.01));
      const depths = [2540, 2600, 2650, 2700, 2745].map((y) => {
        const wall = cap.wall(...cap.fromFrontView(z, y))[0];
        const bounds = extent(side, 'y', 'x', y);
        if (!bounds) throw new Error('Missing side at ' + String(y));
        expect(bounds[0]).toBeLessThan(wall);
        expect(bounds[1]).toBeCloseTo(faceXMm - lipRadiusMm, 1);
        return faceXMm - wall;
      });
      expect(Math.min(...depths)).toBeGreaterThan(50);
      expect(Math.max(...depths)).toBeLessThan(70);
      expect(Math.max(...depths) - Math.min(...depths)).toBeLessThan(10);
    }
  });

  it('короб маршрутного указателя за кромкой крыши лежит под крышей оболочки своего уровня', () => {
    const box = on(partTriangles(build('body.route-indicators', quality)), 'housing');
    const back = span(box, 0)[0];
    const roof = on(partTriangles(buildBodyShell(quality)), 'roof', 'front').filter((tri) =>
      tri.points.some((point) => point[0] > back - 200),
    );
    // Check the last 25 mm of the housing, where it must already be underneath both roofs.
    const hidden = alongEdges(box).filter(
      ([x, y]) => x <= back + 25 && y > frontEnd.route.housingShoulderMm,
    );
    expect(hidden.length).toBeGreaterThan(100);
    // the roof is over every such point: a point with no roof over it would say nothing
    const backdrop = on(partTriangles(buildFrontBackdrop(quality)), 'roof');
    for (const faces of [roof, backdrop]) {
      const over = hidden.map(([x, y, z]) => y - (heightOver(faces, x, z) ?? NaN));
      expect(over.filter(Number.isNaN)).toHaveLength(0);
      expect(Math.max(...over)).toBeLessThan(-1);
    }
  });
});

describe.each(QUALITY_LEVELS)('фары, бампер и зеркала, уровень качества %s', (quality) => {
  const built = new Map(STAGE_PARTS.map((id) => [id, build(id, quality)]));
  const tris = (id: string): Tri[] => partTriangles(built.get(id) ?? build(id, quality));

  it('фары стоят по снимкам в пределах допуска чертежа, ободок и рассеиватель своих диаметров', () => {
    const { centre } = frontEnd.headlamp;
    const { bezelDiameter } = frontMarks.headlamp;
    expect(Math.abs(centre[0] - frontMarks.headlamp.centre[0])).toBeLessThan(
      DIGITIZING_TOLERANCE_MM,
    );
    expect(centre[1]).toBe(frontMarks.headlamp.centre[1]);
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
    // The rim contacts the concealed annular land of the pressing.
    const seat = Math.min(...on(tris('body.front-mask'), 'recess').map((tri) => tri.points[0][0]));
    expect(span(on(tris('body.headlamps'), 'rim'), 0)[0]).toBeCloseTo(seat, 0);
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

  it('обе кромки выреза за бампером стоят вертикально у его торцов', () => {
    const { endXMm, topMm, bottomMm } = frontEnd.bumper;
    const mask = on(tris('body.front-mask'), 'skin-lower');
    for (const side of [-1, 1]) {
      const cheek = mask.filter((t) => t.points.every(([, , z]) => side * z > 0));
      for (const y of [bottomMm + 10, (topMm + bottomMm) / 2, topMm - 1]) {
        expect(extent(cheek, 'y', 'x', y)?.[1]).toBeCloseTo(endXMm, 1);
      }
    }
  });

  it('на обеих площадках есть выступающие рёбра, кронштейны заходят за полки бампера', () => {
    const { step, topMm, bottomMm } = frontEnd.bumper;
    const bumper = tris('body.bumper-front');
    for (const side of [1, -1]) {
      const half = bumper.filter((tri) => tri.points.every(([, , z]) => side * z > 0));
      const steps = on(half, 'steps');
      const [left, right] = span(steps, 2);
      expect((left + right) / 2).toBeCloseTo(side * step.centreZMm, 2);
      expect(right - left).toBeCloseTo(step.widthMm, 2);
      const tread = on(half, 'tread');
      expect(tread.length).toBeGreaterThan(48);
      expect(span(tread, 1)[1]).toBeGreaterThan(span(steps, 1)[1]);
      const brackets = on(half, 'brackets');
      expect(span(brackets, 1)[0]).toBeLessThan(bottomMm + 4);
      expect(span(brackets, 1)[1]).toBeGreaterThan(topMm - 4);
    }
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
