import { BufferGeometry, Float32BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import {
  DRAWING_VIEW_IDS,
  formCurve,
  frontEnd,
  param,
  REFERENCE_TOLERANCE_MM,
  SAGITTA_SECTIONS,
  shellForm,
  SMOOTHNESS_LIMIT_DEG,
} from '../../data/index';
import {
  bend,
  drawnOutline,
  extent,
  maxFaceAngle,
  openEdges,
  outlineDeviation,
  partTriangles,
  pointsToOutline,
  sectionCurve,
  type Tri,
} from '../checks/form';
import { ReferenceSurface } from '../checks/reference';
import { QUALITY_LEVELS } from '../core/builtPart';
import type { Pt } from '../core/curve';
import type { Vec3 } from '../core/meshBuilder';
import { buildBodyShell, buildReferenceShell } from './shell';
import { endLean, roofHeight } from './shellForm';
import { roofEdgePoint, shellGrid } from './shellGrid';

const reference = new ReferenceSurface(buildReferenceShell());

/**
 * What the front must bend in plan across the chord of the test at a height. Up to the lower edge
 * of the mask the cap follows the drawn contour. Beside the panes it is the V of their planes,
 * read from the photographs. Between the two the corner draws in to the belt and the bend of the
 * drawing is not kept (shellForm.frontCap): there the wall keeps the bow of its middle.
 */
function frontBend(y: number): number {
  const { glazingTransition, veeDeg, bowMm } = shellForm.frontCap;
  if (y <= frontEnd.mask.bottomMm) return drawnBend.end('front') - tolerance;
  if (y <= glazingTransition[1]) return bowMm;
  return SAGITTA_SECTIONS.endChordHalfWidthMm * Math.tan((veeDeg * Math.PI) / 180) - tolerance;
}

/** The named sections of the data and the sections half-way between them. */
function withMidpoints(values: readonly number[]): number[] {
  return values.flatMap((value, i) => {
    const next = values[i + 1];
    return next === undefined ? [value] : [value, (value + next) / 2];
  });
}

const cross = formCurve('cross-contour');
const gutter = cross.marks?.gutter ?? 0;
const tolerance = cross.toleranceMm;
const roofHalf = cross.points.slice(0, gutter + 1);
/** Bends of the digitized curves: what the surfaces of the model must not fall short of. */
const drawnBend = {
  roof: bend([...roofHalf.map(([z, y]): Pt => [-z, y]), ...roofHalf]),
  side: bend(cross.points.slice(gutter).map(([z, y]): Pt => [y, z])),
  end(which: 'rear' | 'front'): number {
    const seam = shellForm.capSeamMm;
    const inCap = ([x]: Pt): boolean =>
      which === 'rear' ? x < shellForm.rear.xMm + seam : x > shellForm.front.xMm - seam;
    const half = formCurve('plan-contour').points.filter(inCap);
    const chord = SAGITTA_SECTIONS.endChordHalfWidthMm;
    return bend(
      [...half.map(([x, z]): Pt => [-z, x]), ...half.map(([x, z]): Pt => [z, x])],
      -chord,
      chord,
    );
  },
};

/**
 * How far the roof edge of an end stands from the arc of the data: the cut of the cap along the
 * axis of the body, above the place where the arc leaves the wall. The centre of the arc comes
 * from the lean of the end and the height of the roof, not from the code that builds the shell.
 */
function roofEdgeMiss(tris: readonly Tri[], end: 'rear' | 'front'): number {
  const { radiusMm } = shellForm.roofEdge;
  const apex = shellForm.roof.apexHeightMm;
  const { slope, fromHeightMm } = shellForm.lean[end];
  const corner = shellForm[end].xMm + slope * (apex - fromHeightMm);
  const turn = Math.acos(Math.abs(slope) / Math.hypot(slope, 1));
  const reach = radiusMm * Math.tan(turn / 2);
  const centre: Pt = [corner + (end === 'rear' ? reach : -reach), apex - radiusMm];
  const leavesWall = apex - reach / Math.hypot(slope, 1);
  const arc = sectionCurve(tris, end, { axis: 'z', at: 1 }, 'x', 'y').filter(
    ([, y]) => y >= leavesWall,
  );
  if (arc.length < 3 || Math.max(...arc.map(([, y]) => y)) < apex - 0.1) return Infinity;
  return Math.max(
    ...arc.map(([x, y]) => Math.abs(Math.hypot(x - centre[0], y - centre[1]) - radiusMm)),
  );
}

function spanOf(tris: readonly Tri[], axis: 0 | 1 | 2): readonly [number, number] {
  const values = tris.flatMap((tri) => tri.points.map((point) => point[axis]));
  return [values.reduce((a, b) => Math.min(a, b)), values.reduce((a, b) => Math.max(a, b))];
}

describe.each(QUALITY_LEVELS)('оболочка кузова, уровень качества %s', (quality) => {
  const part = buildBodyShell(quality);
  const tris = partTriangles(part);

  it('замыкает одно тело: у каждого ребра две грани', () => {
    expect(openEdges(tris)).toBe(0);
  });

  it.each(DRAWING_VIEW_IDS)(
    'тест очертаний: вид %s сходится с чертежом и обмером юбки по фото',
    (view) => {
      const deviation = outlineDeviation(tris, view, 'photo-skirt');
      expect(deviation.curveToModel.maxMm).toBeLessThanOrEqual(tolerance);
      expect(deviation.modelToCurve === undefined).toBe(!drawnOutline(view).closed);
      expect(deviation.modelToCurve?.maxMm ?? 0).toBeLessThanOrEqual(tolerance);
    },
  );

  it('показывает оба наклона бортов и сохраняет полную ширину между молдингами', () => {
    // Read the actual triangles along each side. The thresholds do
    // not use the profile constants or the transformed drawing points.
    for (const side of ['side-left', 'side-right']) {
      const panel = tris.filter((t) => t.surface === side);
      for (const [y, half] of [
        [385, 1212],
        [600, 1234],
        [760, 1250],
        [1410, 1250],
        [1476, 1250],
        [2466, 1201],
        [2560, 1197],
      ] as const) {
        const span = extent(panel, 'y', 'z', y);
        if (!span) throw new Error(side);
        for (const z of span) expect(Math.abs(Math.abs(z) - half)).toBeLessThan(1.5);
      }
    }
  });

  it('тест гладкости: внутри названной поверхности нет изломов', () => {
    for (const piece of part.fixed.filter((item) => item.surface !== 'bottom')) {
      const angle = maxFaceAngle(piece.geometry);
      expect(
        angle.deg,
        `${piece.surface ?? ''} у точки ${angle.at.join(', ')}`,
      ).toBeLessThanOrEqual(SMOOTHNESS_LIMIT_DEG[quality]);
    }
  });

  it('кромка крыши у торцов скруглена радиусом из данных', () => {
    for (const end of ['rear', 'front'] as const) {
      expect(roofEdgeMiss(tris, end), end).toBeLessThanOrEqual(0.5);
    }
  });

  it('тест опорной поверхности: вершины лежат на опорной оболочке', () => {
    // Dense roof sections can exceed the argument limit of Math.max(...points).
    let far = 0;
    for (const tri of tris) {
      for (const point of tri.points) far = Math.max(far, reference.distanceMm(point));
    }
    expect(far).toBeLessThanOrEqual(REFERENCE_TOLERANCE_MM[quality]);
  });

  it('размеры сходятся с данными до миллиметра', () => {
    const [rear, front] = spanOf(tris, 0);
    const [, top] = spanOf(tris, 1);
    const [left, right] = spanOf(tris, 2);
    expect(-rear).toBeCloseTo(param('body.rear-overhang').value, 0);
    expect(front - param('body.wheelbase').value).toBeCloseTo(
      param('body.front-overhang').value,
      0,
    );
    expect(right - left).toBeCloseTo(param('body.width').value, 0);
    expect(top).toBeCloseTo(param('body.height-front').value, 0);
  });
});

describe.each(QUALITY_LEVELS)('изгиб оболочки кузова, уровень качества %s', (quality) => {
  const tris = partTriangles(buildBodyShell(quality));

  it('тест стрелы: крыша и боковины изогнуты не меньше, чем на чертеже', () => {
    for (const at of withMidpoints(SAGITTA_SECTIONS.stationsMm)) {
      const cut = { axis: 'x', at } as const;
      expect(bend(sectionCurve(tris, 'roof', cut, 'z', 'y'))).toBeGreaterThanOrEqual(
        drawnBend.roof - tolerance,
      );
      for (const side of ['side-right', 'side-left'] as const) {
        expect(bend(sectionCurve(tris, side, cut, 'y', 'z'))).toBeGreaterThanOrEqual(
          drawnBend.side - tolerance,
        );
      }
    }
  });

  it('тест стрелы: задняя часть изогнута в плане не меньше, чем на чертеже, лобовая — чем на снимках', () => {
    const chord = SAGITTA_SECTIONS.endChordHalfWidthMm;
    for (const at of withMidpoints(SAGITTA_SECTIONS.heightsMm)) {
      const bendOf = (end: 'rear' | 'front'): number =>
        bend(sectionCurve(tris, end, { axis: 'y', at }, 'z', 'x'), -chord, chord);
      expect(bendOf('rear'), `rear ${String(at)}`).toBeGreaterThanOrEqual(
        drawnBend.end('rear') - tolerance,
      );
      expect(bendOf('front'), `front ${String(at)}`).toBeGreaterThanOrEqual(frontBend(at));
    }
  });

  it('середина лобовой части нигде не плоская: стрела не меньше заданной выпуклости', () => {
    const half = shellForm.front.flatHalfWidthMm;
    const heights = [
      ...withMidpoints(SAGITTA_SECTIONS.heightsMm),
      ...shellForm.frontCap.tighten,
      ...shellForm.frontCap.glazingTransition,
      frontEnd.mask.paintSplitMm,
    ];
    for (const at of heights) {
      const curve = sectionCurve(tris, 'front', { axis: 'y', at }, 'z', 'x');
      expect(bend(curve, -half, half), String(at)).toBeGreaterThanOrEqual(
        shellForm.frontCap.bowMm - 0.5,
      );
    }
  });
});

// The cut along the axis shows the arc itself. Away from the axis and round the corners of a cap
// the rounding is held to what must be true of it at every place of the plan contour: it ends on
// the roof, goes into the body across the contour and no farther than its radius, is whole on the
// middle of the end and gone at the seam of the cap, and a side has none. The contour is the one
// the top of the wall stands on: on the front cap it is not the drawn one (frontCap).
describe.each(QUALITY_LEVELS)('кромка крыши вокруг колпаков, уровень качества %s', (quality) => {
  const { stations, flat, frontFlat, rearSeam, frontSeam } = shellGrid(quality);
  const { radiusMm } = shellForm.roofEdge;
  const plan = (i: number): Pt => {
    const at = stations[Math.min(Math.max(i, 0), stations.length - 1)];
    return at === undefined ? [0, 0] : at.top;
  };

  it('скругление кончается на крыше, уходит внутрь кузова поперёк контура и сходит на нет у шва', () => {
    stations.forEach((at, i) => {
      const place = String(i);
      if (i > rearSeam && i < frontSeam) {
        expect(at.crown, place).toHaveLength(0);
        return;
      }
      const [x, y, z] = roofEdgePoint(at);
      const inward: Pt = [x - (at.top[0] + endLean(at.top[0], at.topY)), z - at.topZ];
      const size = Math.hypot(...inward);
      const along: Pt = [plan(i + 1)[0] - plan(i - 1)[0], plan(i + 1)[1] - plan(i - 1)[1]];
      const skew = (inward[0] * along[0] + inward[1] * along[1]) / (size * Math.hypot(...along));
      expect(Math.abs(y - roofHeight(z)), place).toBeLessThan(0.01);
      expect(inward[0] * (i <= rearSeam ? 1 : -1), place).toBeGreaterThan(-0.01);
      expect(inward[1], place).toBeLessThan(0.01);
      expect(size, place).toBeLessThanOrEqual(radiusMm);
      if (size > 1) expect(Math.abs(skew), place).toBeLessThan(0.25);
      if (i < flat || i >= stations.length - frontFlat)
        expect(size, place).toBeGreaterThan(0.9 * radiusMm);
      if (i === rearSeam || i === frontSeam) expect(size, place).toBeLessThan(0.01);
    });
  });
});

describe('тесты формы замечают нарушение', () => {
  const tris = partTriangles(buildBodyShell('medium'));
  const moved = (change: (point: Vec3, tri: Tri) => Vec3): Tri[] =>
    tris.map((tri) => {
      const [a, b, c] = tri.points;
      return { ...tri, points: [change(a, tri), change(b, tri), change(c, tri)] };
    });

  it('плоская крыша роняет тест стрелы и тест очертаний', () => {
    const roofHeights = tris
      .filter((tri) => tri.surface === 'roof')
      .flatMap((tri) => tri.points.map((point) => point[1]));
    const eaves = Math.min(...roofHeights);
    const flat = moved(([x, y, z]) => [x, Math.min(y, eaves), z]);
    expect(bend(sectionCurve(flat, 'roof', { axis: 'x', at: 2400 }, 'z', 'y'))).toBeLessThan(
      drawnBend.roof - tolerance,
    );
    expect(outlineDeviation(flat, 'front').curveToModel.maxMm).toBeGreaterThan(tolerance);
  });

  it('плоский торец со срезанными углами роняет тест стрелы', () => {
    const boxed = moved(([x, y, z]) => [
      Math.max(x, shellForm.rear.xMm + shellForm.capSeamMm),
      y,
      z,
    ]);
    const chord = SAGITTA_SECTIONS.endChordHalfWidthMm;
    const curve = sectionCurve(boxed, 'rear', { axis: 'y', at: 1400 }, 'z', 'x');
    expect(bend(curve, -chord, chord)).toBeLessThan(drawnBend.end('rear') - tolerance);
  });

  it('острая кромка крыши у торца не сходит за скруглённую', () => {
    const apex = shellForm.roof.apexHeightMm;
    const { slope, fromHeightMm } = shellForm.lean.rear;
    const corner = shellForm.rear.xMm + slope * (apex - fromHeightMm);
    const sharp = moved(([x, y, z]) => [
      y > apex - shellForm.roofEdge.radiusMm ? Math.min(x, corner) : x,
      y,
      z,
    ]);
    expect(roofEdgeMiss(sharp, 'rear')).toBeGreaterThan(5);
  });

  it('кузов уже на 40 мм роняет тест очертаний на плане и на виде спереди', () => {
    const narrow = moved(([x, y, z]) => [x, y, z * 0.984]);
    expect(outlineDeviation(narrow, 'plan').modelToCurve?.maxMm).toBeGreaterThan(tolerance);
    expect(outlineDeviation(narrow, 'front').curveToModel.maxMm).toBeGreaterThan(tolerance);
  });

  it('пустая модель и нечисловая точка не сходят за нулевое отклонение', () => {
    expect(outlineDeviation([], 'plan').modelToCurve?.maxMm).toBe(Infinity);
    expect(pointsToOutline(tris, 'plan', [[Number.NaN, 0]]).maxMm).toBe(Infinity);
  });

  it('вынутая грань делает тело незамкнутым', () => {
    expect(openEdges(tris.slice(1))).toBeGreaterThan(0);
  });

  it('излом внутри поверхности виден тесту гладкости', () => {
    const folded = new BufferGeometry();
    folded.setAttribute(
      'position',
      new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0.5, 1], 3),
    );
    folded.setIndex([0, 2, 1, 1, 2, 3]);
    expect(maxFaceAngle(folded).deg).toBeGreaterThan(SMOOTHNESS_LIMIT_DEG.mobile);
  });

  it('точка в 40 мм от оболочки отстоит от опорной поверхности на 40 мм', () => {
    expect(reference.distanceMm([2000, 1000, shellForm.wall.halfWidthMm + 40])).toBeCloseTo(40, 0);
  });
});
