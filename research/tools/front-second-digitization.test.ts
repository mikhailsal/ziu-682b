// The second, independent digitization of the details of the front end against the first one
// (src/data/body/frontFeatures.ts) and against the model. The second one lives in
// research/tools/front-second-digitization.json as pixels of the drawing; here its points become
// millimetres of the project frame through the calibration of the views.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DIGITIZING_TOLERANCE_MM,
  drawingViews,
  frontMarks,
  frontOutlines,
  viewAxisToMm,
} from '../../src/data/index';
import type { FormPoint, FrontOutline, FrontOutlineId } from '../../src/data/index';
import {
  frontOutlineChecks,
  partBuilders,
  pointsToOutline,
  type BuiltPart,
} from '../../src/model/index';

const second = JSON.parse(
  readFileSync(new URL('front-second-digitization.json', import.meta.url), 'utf8'),
) as {
  outlines: Record<FrontOutlineId, number[]>;
  marks: {
    pillar: [number, number];
    beltMoulding: [number, number, number, number];
    emblemCentre: [number, number];
    emblemDiameter: number;
    emblemBar: [number, number, number, number];
    bumperStep: [number, number, number, number];
    headlampCentre: [number, number];
    headlampBezelDiameter: number;
    headlampLensDiameter: number;
    bumperLines: number[];
    sideBeltFront: number;
  };
};

const front = drawingViews.front;
const side = drawingViews['side-right'];
/** Millimetres across the front view for a length of pixels. */
const MM_PER_PX = Math.abs(viewAxisToMm(front.horizontal, 1) - viewAxisToMm(front.horizontal, 0));

function toMm(outline: FrontOutline): FormPoint[] {
  const frame = drawingViews[outline.view];
  const flat = second.outlines[outline.id];
  const points: FormPoint[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    points.push([
      viewAxisToMm(frame.horizontal, flat[i] ?? 0),
      viewAxisToMm(frame.vertical, flat[i + 1] ?? 0),
    ]);
  }
  return points;
}

/** The distance from a point to a closed polyline. */
function toLine(p: FormPoint, line: readonly FormPoint[]): number {
  let best = Infinity;
  for (let i = 0; i < line.length; i += 1) {
    const [ax, ay] = line[i] ?? [0, 0];
    const [bx, by] = line[(i + 1) % line.length] ?? [0, 0];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t =
      len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / len2));
    best = Math.min(best, Math.hypot(p[0] - (ax + t * dx), p[1] - (ay + t * dy)));
  }
  return best;
}

/**
 * The three nested lines of the route box. Below this height both digitizations read the same
 * three lines. Above it the outer line of the box runs into the line of the roof and is not
 * drawn, and the two digitizations name the remaining lines differently: the second one calls
 * «короб» the line the first one calls «рамка». Looked up in the image: the lines stand at 2797
 * and 2779 mm, the spacing of the sides and the bottom (17 and 18 mm) puts the box itself at
 * 2815 mm, under the roof line, so the first reading stays. A point of this band is therefore held
 * against the nearest of the three lines, whatever its name.
 */
const ROUTE: readonly FrontOutlineId[] = ['route-housing', 'route-frame', 'route-window'];
const ROUTE_TOP_BAND_MM = 2740;
/** The top of the box in the first digitization is placed by the spacing, not read: not compared. */
const INFERRED_ABOVE_MM = 2800;
/**
 * The outline whose rear edge the side view of the drawing puts where the photographs do not: the
 * model follows the photographs, and only the front edge is compared (open question).
 */
const KNOWN_OFF: FrontOutlineId = 'side-windscreen';

const inTopBand = (id: FrontOutlineId, [, y]: FormPoint): boolean =>
  ROUTE.includes(id) && y >= ROUTE_TOP_BAND_MM;

const outlineOf = (id: FrontOutlineId): FrontOutline => {
  const found = frontOutlines.find((item) => item.id === id);
  if (found === undefined) throw new Error(`no outline ${id}`);
  return found;
};

describe('вторая оцифровка лобовой части', () => {
  it('даёт те же одиннадцать очертаний, что и первая', () => {
    expect(Object.keys(second.outlines).sort()).toEqual(frontOutlines.map((o) => o.id).sort());
    for (const outline of frontOutlines) expect(toMm(outline).length).toBeGreaterThanOrEqual(10);
  });

  it.each(frontOutlines.map((outline) => [outline.id, outline] as const))(
    'сходится с первой в пределах допуска: %s',
    (id, outline) => {
      const mine = toMm(outline);
      const lineOf = (other: FrontOutlineId, which: 'first' | 'second'): FormPoint[] =>
        which === 'first' ? [...outlineOf(other).points] : toMm(outlineOf(other));
      const gap = (point: FormPoint, which: 'first' | 'second'): number =>
        inTopBand(id, point)
          ? Math.min(...ROUTE.map((other) => toLine(point, lineOf(other, which))))
          : toLine(point, lineOf(id, which));
      for (const point of mine) {
        expect(gap(point, 'first'), `вторая ${point.join(', ')}`).toBeLessThanOrEqual(
          DIGITIZING_TOLERANCE_MM,
        );
      }
      const read = outline.points.filter(
        ([, y]) => !(id === 'route-housing' && y > INFERRED_ABOVE_MM),
      );
      for (const point of read) {
        expect(gap(point, 'second'), `первая ${point.join(', ')}`).toBeLessThanOrEqual(
          DIGITIZING_TOLERANCE_MM,
        );
      }
    },
  );

  it('модель сходится со второй оцифровкой, кроме записанного расхождения со снимками', () => {
    const build = (id: string): BuiltPart => {
      const builder = partBuilders[id];
      if (builder === undefined) throw new Error(`no builder for ${id}`);
      return builder('high');
    };
    const checks = frontOutlineChecks(build, 'high');
    const far = (id: FrontOutlineId, points: readonly FormPoint[]): number => {
      const check = checks.find((item) => item.outline.id === id);
      if (check === undefined) throw new Error(`no check ${id}`);
      return points.length === 0
        ? 0
        : pointsToOutline(check.tris, check.outline.view, points).maxMm;
    };
    for (const check of checks) {
      const id = check.outline.id;
      const points = toMm(check.outline).filter(check.compared);
      const limit = DIGITIZING_TOLERANCE_MM;
      expect(
        far(
          id,
          points.filter((point) => !inTopBand(id, point)),
        ),
        id,
      ).toBeLessThanOrEqual(limit);
      for (const point of points.filter((item) => inTopBand(id, item))) {
        const nearest = Math.min(...ROUTE.map((other) => far(other, [point])));
        expect(nearest, `${id} ${point.join(', ')}`).toBeLessThanOrEqual(limit);
      }
    }
    // the rear edge of the drawing is as far from the model in the second digitization as well
    const sideGlass = checks.find((item) => item.outline.id === KNOWN_OFF);
    expect(far(KNOWN_OFF, toMm(outlineOf(KNOWN_OFF)))).toBeGreaterThan(DIGITIZING_TOLERANCE_MM);
    expect(sideGlass?.outline.note).toContain('front-windscreen-vee');
  });
});

describe('одиночные размеры второй оцифровки', () => {
  it('сходятся с первой оцифровкой', () => {
    const m = second.marks;
    const z = (px: number): number => viewAxisToMm(front.horizontal, px);
    const y = (py: number): number => viewAxisToMm(front.vertical, py);
    const near = (a: number, b: number, limit = DIGITIZING_TOLERANCE_MM): void => {
      expect(Math.abs(a - b), `${String(a)} против ${String(b)}`).toBeLessThanOrEqual(limit);
    };
    near(z(m.pillar[0]), frontMarks.pillarZ[0], 4);
    near(z(m.pillar[1]), frontMarks.pillarZ[1], 4);
    near(y(m.beltMoulding[1]), frontMarks.beltMoulding.y[1], 7);
    near(y(m.beltMoulding[3]), frontMarks.beltMoulding.y[0], 7);
    near(z(m.beltMoulding[0]), frontMarks.beltMoulding.z[0], 7);
    near(z(m.beltMoulding[2]), frontMarks.beltMoulding.z[1], 7);
    near(z(m.emblemCentre[0]), frontMarks.emblem.centre[0], 7);
    near(y(m.emblemCentre[1]), frontMarks.emblem.centre[1], 7);
    near(m.emblemDiameter * MM_PER_PX, frontMarks.emblem.ringDiameter, 7);
    near(z(m.headlampCentre[0]), frontMarks.headlamp.centre[0], 4);
    near(y(m.headlampCentre[1]), frontMarks.headlamp.centre[1], 4);
    near(m.headlampBezelDiameter * MM_PER_PX, frontMarks.headlamp.bezelDiameter, 4);
    near(m.headlampLensDiameter * MM_PER_PX, frontMarks.headlamp.lensDiameter, 4);
    m.bumperLines.forEach((py, i) => {
      near(y(py), frontMarks.bumperLinesY[i] ?? NaN, 4);
    });
    near(viewAxisToMm(side.horizontal, m.sideBeltFront), frontMarks.beltMoulding.sideViewFrontX, 7);
    const bar = frontMarks.emblem.bar;
    [z(m.emblemBar[0]), y(m.emblemBar[1]), z(m.emblemBar[2]), y(m.emblemBar[3])].forEach(
      (value, i) => {
        near(value, bar[i] ?? NaN, 7);
      },
    );
    near(z(m.bumperStep[0]), frontMarks.bumperStep.z[0], 7);
    near(z(m.bumperStep[2]), frontMarks.bumperStep.z[1], 7);
  });
});
