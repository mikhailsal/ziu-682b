// The headlamp recess read as a tray (frontEnd.headlamp.tray): the second reading the stand shows
// beside the model as it stands. The mouth has sides bowed all the way; behind the rolled lip the
// walls run out into a flat floor square to the lamp axis, and the lamp reaches the floor as a can.
import { describe, expect, it } from 'vitest';
import { frontEnd } from '../../../data/index';
import { openEdges, partTriangles, type Tri } from '../../checks/form';
import { QUALITY_LEVELS, type QualityLevel } from '../../core/builtPart';
import { partBuilders, partBuildersFor } from '../../registry';
import { frontBackdropOf } from '../shell';
import { HEADLAMPS_ID } from './headlamps';
import { FrontLayout, ring } from './layout';
import { FRONT_MASK_ID, recessOpening, skinFace, skinGrid } from './mask';
import { trayFloor, trayMouth, wallSection } from './tray';

const { headlamp } = frontEnd;
const { tray } = headlamp;
const [centreZ, centreY] = headlamp.centre;

const trays = partBuildersFor('tray');

function tris(id: string, quality: QualityLevel, niche: 'funnel' | 'tray'): Tri[] {
  const builder = partBuildersFor(niche)[id];
  if (builder === undefined) throw new Error(`no builder for ${id}`);
  return partTriangles(builder(quality));
}

const on = (all: readonly Tri[], ...surfaces: string[]): Tri[] =>
  all.filter((tri) => surfaces.includes(tri.surface));

function span(all: readonly Tri[], axis: 0 | 1 | 2): [number, number] {
  const values = all.flatMap((tri) => tri.points.map((point) => point[axis]));
  return [Math.min(...values), Math.max(...values)];
}

/** The triangles as one sorted text: two builds of the same surface give the same text. */
function print(all: readonly Tri[]): string {
  return all
    .map((tri) => tri.points.map((point) => point.map((v) => v.toFixed(2)).join(',')).join(' '))
    .sort()
    .join('\n');
}

/** The slopes of the pieces of a section, radians down from the panel. */
function slopes(line: readonly (readonly [number, number])[]): number[] {
  return line.slice(1).map(([across, down], i) => {
    const [a, b] = line[i] ?? [0, 0];
    return Math.atan2(down - b, across - a);
  });
}

/** Which way a ring bends at point `i`: the cross product of the two pieces that meet after it. */
function turn(points: readonly (readonly [number, number])[], i: number): number {
  const at = (k: number): readonly [number, number] => points[(i + k) % points.length] ?? [0, 0];
  const [a, b, c] = [at(0), at(1), at(2)];
  return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
}

describe('два прочтения ниши фары', () => {
  it('воронка остаётся моделью по умолчанию, лоток заменяет только маску и фары', () => {
    expect(partBuildersFor('funnel')).toBe(partBuilders);
    for (const id of Object.keys(partBuilders)) {
      const replaced = id === FRONT_MASK_ID || id === HEADLAMPS_ID;
      expect(trays[id] === partBuilders[id], id).toBe(!replaced);
    }
  });

  it('стенка скатывается с кромки, идёт к дну без возврата и входит в него по касательной', () => {
    for (const width of [20, 30, 45]) {
      for (const depth of [12, 22, 40, 70]) {
        const line = wallSection(width, depth, 8);
        const name = `${String(width)}×${String(depth)}`;
        expect(line[0]).toEqual([0, 0]);
        const last = line[line.length - 1] ?? [0, 0];
        expect(last[0], name).toBeCloseTo(width, 9);
        expect(last[1], name).toBeCloseTo(depth, 9);
        const turn = slopes(line);
        const steepest = Math.max(...turn);
        const at = turn.indexOf(steepest);
        // down the rolled lip the slope only grows, down the fillet it only falls to the floor
        turn.forEach((slope, i) => {
          expect(slope, name).toBeGreaterThan(0);
          if (i > 0 && i <= at)
            expect(slope, name).toBeGreaterThanOrEqual((turn[i - 1] ?? 0) - 1e-9);
          if (i > at + 1) expect(slope, name).toBeLessThanOrEqual((turn[i - 1] ?? 0) + 1e-9);
        });
        expect(steepest, name).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
        // the last piece of eight lies within a sixteenth of the turn of the floor
        expect(turn[turn.length - 1] ?? 1, name).toBeLessThan(steepest / 8);
      }
    }
    expect(wallSection(30, 22, 0)).toEqual([
      [0, 0],
      [30, 22],
    ]);
  });

  it('кромка продолжает панель: стенка начинается с её уклона', () => {
    for (const start of [-0.17, 0, 0.17]) {
      const [first, second] = slopes(wallSection(38, 40, 24, start));
      // the first of twelve pieces of the lip: half a piece past the slope of the panel
      expect(first ?? 0).toBeGreaterThan(start);
      expect((first ?? 0) - start).toBeLessThan(0.08);
      expect(second ?? 0).toBeGreaterThan(first ?? 0);
    }
  });

  it('стенка у́же двух своих радиусов сохраняет их соотношение', () => {
    const radii = tray.lipRadiusMm + tray.footRadiusMm;
    expect(headlamp.recess.y[1] - tray.floor.y[1]).toBeLessThan(radii);
    const line = wallSection(20, 50, 8);
    const steepest = Math.max(...slopes(line));
    expect(steepest).toBeGreaterThan(1.2);
    expect(steepest).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
  });
});

describe.each(QUALITY_LEVELS)('проём лотка, уровень качества %s', (quality) => {
  const layout = new FrontLayout(quality);

  it('бок проёма выгнут по всей высоте, без прямого участка, верх и низ пологие', () => {
    const [[, flat], , , [reach, half]] = headlamp.shoulder;
    const { sideRadiusMm: side, breakDeg, cornerRadiusMm: corner, lipRiseMm } = tray.mouth;
    const lean = (breakDeg * Math.PI) / 180;
    const quarter = trayMouth(layout.density.corner);
    expect(quarter).toHaveLength(layout.density.corner + 1);
    expect(quarter[0]).toEqual([0, flat]);
    expect(quarter[quarter.length - 1]).toEqual([reach, half]);
    // every piece turns the same way: no straight run and no dent from the side to the top
    for (let i = 0; i + 2 < quarter.length; i += 1) {
      expect(turn(quarter, i), String(i)).toBeLessThan(0);
    }
    // only the two ends lie on lines of the grid of the skin
    for (const [x, y] of quarter.slice(1, -1)) {
      expect(x).toBeGreaterThan(0.05);
      expect(half - y).toBeGreaterThan(0.05);
    }
    // the halves of the side meet in a slight break: the first piece already leans inwards
    const [x1, y1] = quarter[1] ?? [0, 0];
    expect(Math.atan2(x1, y1 - flat)).toBeGreaterThan(lean);
    expect(Math.atan2(x1, y1 - flat)).toBeLessThan(lean + 0.15);
    expect(breakDeg).toBeGreaterThan(0);
    expect(breakDeg).toBeLessThanOrEqual(5);
    // the chords stand inside the arc of the side: at least as far in as the arc itself
    const inAt = (line: readonly (readonly [number, number])[], y: number): number => {
      const k = line.findIndex((point) => point[1] >= y);
      const [a, b] = [line[k - 1] ?? [0, 0], line[k] ?? [0, 0]];
      return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
    };
    for (const y of [40, 60, 80]) {
      const arc =
        side * Math.cos(lean) - Math.sqrt(side ** 2 - (y - flat + side * Math.sin(lean)) ** 2);
      expect(inAt(quarter, y), String(y)).toBeGreaterThanOrEqual(arc - 1e-9);
      if (quality === 'high') expect(inAt(quarter, y) - arc, String(y)).toBeLessThan(0.5);
    }
    // 50 mm off mid-height the first reading is still within a millimetre of the side
    const opening = recessOpening(layout, 1);
    const first = opening.corners[3].map(([u, v]): [number, number] => [
      u - opening.u0,
      v - centreY,
    ]);
    expect(first).toHaveLength(quarter.length);
    if (quality !== 'mobile') {
      expect(inAt(first, 50)).toBeLessThan(1.2);
      expect(inAt(quarter, 50)).toBeGreaterThan(2);
    }
    // the last piece gains the last of the height from the corner to the end of the outline
    const [x, y] = quarter[quarter.length - 2] ?? [0, 0];
    expect(half - y).toBeCloseTo(lipRiseMm, 9);
    expect(x).toBeGreaterThan(corner * 0.9);
    expect(x).toBeLessThan(reach - 30);
  });
});

describe.each(QUALITY_LEVELS)('сетка обшивки у лотка, уровень качества %s', (quality) => {
  const mask = tris(FRONT_MASK_ID, quality, 'tray');
  const layout = new FrontLayout(quality);
  const mouth = ring(recessOpening(layout, 1, 'tray'), layout.density.corner);

  it('проём у лотка свой и чуть шире, обшивка и подложка идут по его сетке', () => {
    expect(openEdges(mask)).toBe(0);
    // as high as the mouth of the first reading, a few millimetres wider at each side, and
    // with as many points, corner for corner
    const first = ring(recessOpening(layout, 1), layout.density.corner);
    expect(mouth).toHaveLength(first.length);
    const reach = (points: readonly (readonly [number, number])[], axis: 0 | 1): number[] => [
      Math.min(...points.map((point) => point[axis])),
      Math.max(...points.map((point) => point[axis])),
    ];
    const [low = 0, high = 0] = reach(mouth, 0);
    const [lowBefore = 0, highBefore = 0] = reach(first, 0);
    for (const gain of [lowBefore - low, high - highBefore]) {
      expect(gain).toBeGreaterThan(1);
      expect(gain).toBeLessThan(10);
    }
    expect(reach(mouth, 1)).toEqual(reach(first, 1));
    expect(tray.mouthBox.y).toEqual(headlamp.recess.y);
    // the lines across follow the mouth, the levels are those of the first reading
    const [own, shared] = [skinGrid(layout, 'tray'), skinGrid(layout)];
    expect(own.levels).toEqual(shared.levels);
    const across = (runs: readonly number[], z: number): boolean =>
      runs.some((run) => Math.abs(run - layout.surface.runAt(z)) < 1e-6);
    for (const z of tray.mouthBox.z) {
      expect(across(own.runs, z), String(z)).toBe(true);
      expect(across(shared.runs, z), String(z)).toBe(false);
    }
    // the roof of the backdrop meets the skin of this reading at every line of its grid
    const vertices = (triangles: Tri[]): Set<string> =>
      new Set(triangles.flatMap((tri) => tri.points.map((point) => point.join(','))));
    const skin = vertices(on(mask, 'skin-upper'));
    const roof = vertices(on(partTriangles(frontBackdropOf('tray')(quality)), 'roof'));
    for (const run of own.runs) {
      const point = layout.surface
        .crown(run, 1)
        .map((v) => Math.fround(Math.round(v * 1000) / 1e6) * 1000)
        .join(',');
      expect(skin.has(point), point).toBe(true);
      expect(roof.has(point), point).toBe(true);
    }
  });
});

describe.each(QUALITY_LEVELS)('стенки лотка, уровень качества %s', (quality) => {
  const layout = new FrontLayout(quality);
  const mouth = ring(recessOpening(layout, 1, 'tray'), layout.density.corner);
  const box = layout.opening(tray.floor, [0, 0], 1);
  const floor = trayFloor(mouth, box);

  it('стенка от каждой точки проёма кончается на контуре дна, и стенки не пересекаются', () => {
    const r = tray.floorCornerMm;
    expect(floor).toHaveLength(mouth.length);
    for (const [u, v] of floor) {
      const du = Math.max(box.u0 + r - u, u - (box.u1 - r), 0);
      const dv = Math.max(box.v0 + r - v, v - (box.v1 - r), 0);
      // on a straight side one of the two is the radius and the other nothing
      expect(Math.hypot(du, dv), `${String(u)}, ${String(v)}`).toBeCloseTo(r, 6);
    }
    // the feet go round the floor in the order of the mouth, never back
    const way = Math.sign(turn(mouth, 0) || turn(mouth, 1) || turn(mouth, 2));
    floor.forEach((_, i) => {
      expect(way * turn(floor, i), String(i)).toBeGreaterThanOrEqual(-1e-6);
    });
  });

  it('углы дна широкие: в углу ниши стенка шире, чем сверху и сбоку от него', () => {
    const [[, flat], , , [, half]] = headlamp.shoulder;
    expect(tray.floorCornerMm).toBeGreaterThanOrEqual(50);
    const width = mouth.map(([u, v], i) => {
      const [fu, fv] = floor[i] ?? [0, 0];
      return { v: Math.abs(v - centreY), wide: Math.hypot(fu - u, fv - v) };
    });
    const top = Math.min(...width.filter((wall) => wall.v > half - 0.01).map((wall) => wall.wide));
    const side = Math.max(...width.filter((wall) => wall.v < flat + 0.01).map((wall) => wall.wide));
    const corner = Math.max(...width.map((wall) => wall.wide));
    expect(corner).toBeGreaterThan(top + 15);
    // The flat floor reaches 113–118 mm from the centre of the lamp towards the corner on
    // 1461072, where the round shadow of the lamp lies on it, and not much farther.
    const reach = Math.hypot(
      centreZ - tray.floor.z[0] - tray.floorCornerMm,
      tray.floor.y[1] - centreY - tray.floorCornerMm,
    );
    expect(reach + tray.floorCornerMm).toBeGreaterThan(118);
    expect(reach + tray.floorCornerMm).toBeLessThan(130);
    expect(side).toBeGreaterThan(top);
  });

  it('боковая стенка идёт поперёк и шире всего посередине высоты, где проём выгнут наружу', () => {
    const [low, high] = tray.mouthBox.z;
    const widths = mouth.map(([u, v], i) => {
      const [fu, fv] = floor[i] ?? [0, 0];
      return { u, v, across: Math.abs(fu - u), along: Math.abs(fv - v) };
    });
    const flat = (wall: { v: number }): boolean =>
      wall.v > tray.floor.y[0] + tray.floorCornerMm &&
      wall.v < tray.floor.y[1] - tray.floorCornerMm;
    const inner = widths.filter((wall) => flat(wall) && wall.u < centreZ);
    const outer = widths.filter((wall) => flat(wall) && wall.u > centreZ);
    expect(inner.length).toBeGreaterThanOrEqual(2);
    expect(outer.length).toBeGreaterThanOrEqual(2);
    for (const wall of [...inner, ...outer]) expect(wall.along).toBeCloseTo(0, 6);
    expect(Math.max(...inner.map((wall) => wall.across))).toBeCloseTo(tray.floor.z[0] - low, 6);
    expect(Math.max(...outer.map((wall) => wall.across))).toBeCloseTo(high - tray.floor.z[1], 6);
    // 51–56 mm towards the middle of the body and about 40 mm at the side on the photographs
    expect(tray.floor.z[0] - low).toBeGreaterThanOrEqual(45);
    expect(high - tray.floor.z[1]).toBeGreaterThanOrEqual(35);
  });
});

describe.each(QUALITY_LEVELS)('ниша-лоток, уровень качества %s', (quality) => {
  const mask = tris(FRONT_MASK_ID, quality, 'tray');
  const recess = on(mask, 'recess');
  const door = recess.filter((tri) => tri.points.every((point) => point[2] > 0));
  const flat = door.filter((tri) => tri.points.every(([x]) => Math.abs(x - tray.floorXMm) < 0.002));
  const layout = new FrontLayout(quality);
  const mouth = ring(recessOpening(layout, 1, 'tray'), layout.density.corner);

  it('дно плоское, поперёк оси фары, и выходит из-под ободка', () => {
    const { floor } = tray;
    expect(span(recess, 0)[0]).toBeCloseTo(tray.floorXMm, 2);
    const [z0, z1] = span(flat, 2);
    const [y0, y1] = span(flat, 1);
    expect(z0).toBeCloseTo(floor.z[0], 2);
    expect(z1).toBeCloseTo(floor.z[1], 2);
    // The phone has no point of the mouth over the straight top and bottom of the floor: there
    // the floor is the polygon of the feet, up to 6 mm inside its rounded outline.
    const inside = quality === 'mobile' ? 7 : 0.005;
    expect(y0).toBeGreaterThan(floor.y[0] - 0.005);
    expect(y0).toBeLessThan(floor.y[0] + inside);
    expect(y1).toBeLessThan(floor.y[1] + 0.005);
    expect(y1).toBeGreaterThan(floor.y[1] - inside);
    // A strip of the floor shows on both sides of the bezel at the height of the lamp. It is
    // narrow: the owner finds the flat part small (fifth remark of 14 December 2026).
    expect(centreZ - headlamp.bezelMm / 2 - z0).toBeGreaterThan(4);
    expect(z1 - centreZ - headlamp.bezelMm / 2).toBeGreaterThan(4);
    // The opening under the lamp stays behind its can.
    const hole = Math.min(
      ...flat.flatMap((tri) => tri.points.map(([, y, z]) => Math.hypot(y - centreY, z - centreZ))),
    );
    expect(hole).toBeCloseTo(headlamp.socketRadiusMm, 2);
    expect(hole).toBeLessThan(headlamp.bezelMm / 2 - 3);
  });

  it('у борта ниша мельче, чем к середине кузова, и стенки не выходят из обшивки', () => {
    const lip = mouth.map(skinFace(layout, 0, 'tray'));
    const depths = lip.map(([x]) => x - tray.floorXMm);
    expect(Math.min(...depths)).toBeGreaterThan(15);
    const level = lip.filter(([, y]) => Math.abs(y - centreY) < 40);
    const outer = Math.max(...level.filter(([, , z]) => z > centreZ).map(([x]) => x));
    const inner = Math.max(...level.filter(([, , z]) => z < centreZ).map(([x]) => x));
    expect(outer - tray.floorXMm).toBeGreaterThan(20);
    expect(outer - tray.floorXMm).toBeLessThan(40);
    expect(inner - tray.floorXMm).toBeGreaterThan(50);
    expect(inner - tray.floorXMm).toBeLessThan(70);
    // The roll of the lip stays within a millimetre of the panel it leaves.
    expect(span(door, 0)[1]).toBeLessThanOrEqual(Math.max(...lip.map(([x]) => x)) + 1);
    const [z0, z1] = span(door, 2);
    expect(z0).toBeGreaterThanOrEqual(tray.mouthBox.z[0] - 0.01);
    expect(z1).toBeLessThanOrEqual(tray.mouthBox.z[1] + 0.01);
  });

  it('фара стоит на дне стаканом, остальное в ней без изменений', () => {
    const lamps = tris(HEADLAMPS_ID, quality, 'tray');
    expect(openEdges(lamps)).toBe(0);
    const can = on(lamps, 'can');
    const [x0, x1] = span(can, 0);
    expect(x0).toBeCloseTo(tray.floorXMm, 2);
    expect(x1).toBeCloseTo(headlamp.seatXMm, 2);
    const reach = Math.max(
      ...can.flatMap((tri) =>
        tri.points.map(([, y, z]) => Math.hypot(y - centreY, Math.abs(z) - centreZ)),
      ),
    );
    expect(reach).toBeCloseTo(headlamp.bezelMm / 2 - 3, 1);
    const rest = lamps.filter((tri) => tri.surface !== 'can');
    expect(print(rest)).toBe(print(tris(HEADLAMPS_ID, quality, 'funnel')));
  });
});
