// The headlamp recess read as a tray (frontEnd.headlamp.tray): the second reading the stand shows
// beside the model as it stands. The mouth and the skin stay as they are; behind the lip stand
// four walls and a flat floor square to the lamp axis, and the lamp reaches the floor as a can.
import { describe, expect, it } from 'vitest';
import { frontEnd } from '../../../data/index';
import { openEdges, partTriangles, type Tri } from '../../checks/form';
import { QUALITY_LEVELS, type QualityLevel } from '../../core/builtPart';
import { partBuilders, partBuildersFor } from '../../registry';
import { HEADLAMPS_ID } from './headlamps';
import { FrontLayout, ring } from './layout';
import { FRONT_MASK_ID, recessOpening, skinFace } from './mask';
import { trayFoot, wallSection } from './tray';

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

describe('два прочтения ниши фары', () => {
  it('воронка остаётся моделью по умолчанию, лоток заменяет только маску и фары', () => {
    expect(partBuildersFor('funnel')).toBe(partBuilders);
    for (const id of Object.keys(partBuilders)) {
      const replaced = id === FRONT_MASK_ID || id === HEADLAMPS_ID;
      expect(trays[id] === partBuilders[id], id).toBe(!replaced);
    }
  });

  it('стенка идёт от кромки к дну без излома и без возврата', () => {
    for (const width of [20, 30, 45]) {
      for (const depth of [6, 22, 40, 70]) {
        const line = wallSection(width, depth, 4);
        expect(line[0]).toEqual([0, 0]);
        const last = line[line.length - 1] ?? [0, 0];
        expect(last[0]).toBeCloseTo(width, 9);
        expect(last[1]).toBeCloseTo(depth, 9);
        const turns: number[] = [];
        for (let i = 1; i < line.length; i += 1) {
          const [a, b] = [line[i - 1] ?? [0, 0], line[i] ?? [0, 0]];
          expect(b[0], `${String(width)}×${String(depth)}`).toBeGreaterThanOrEqual(a[0]);
          expect(b[1], `${String(width)}×${String(depth)}`).toBeGreaterThanOrEqual(a[1]);
          turns.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
        }
        // The lip rolls down to the slope of the wall and the fillet takes it back to the floor.
        const steepest = Math.max(...turns);
        for (let i = 1; i < turns.length; i += 1) {
          const step = Math.abs((turns[i] ?? 0) - (turns[i - 1] ?? 0));
          expect(step).toBeLessThanOrEqual(steepest / 4 + 1e-9);
        }
      }
    }
    expect(wallSection(30, 22, 0)).toEqual([
      [0, 0],
      [30, 22],
    ]);
  });

  it('стенка встаёт на скруглённый контур дна напротив своей точки кромки', () => {
    const { floor, floorCornerMm: r } = tray;
    for (const side of [1, -1] as const) {
      // straight across from the middle of a side wall and of the top wall
      expect(trayFoot(centreY, side * 938, side)).toEqual([centreY, side * floor.z[1]]);
      expect(trayFoot(centreY, side * 598, side)).toEqual([centreY, side * floor.z[0]]);
      expect(trayFoot(1087, side * centreZ, side)).toEqual([floor.y[1], side * centreZ]);
      // a corner of the mouth lands on the arc of the corner of the floor
      const [y, z] = trayFoot(1080, side * 930, side);
      expect(Math.hypot(y - (floor.y[1] - r), side * z - (floor.z[1] - r))).toBeCloseTo(r, 9);
    }
  });
});

describe.each(QUALITY_LEVELS)('ниша-лоток, уровень качества %s', (quality) => {
  const mask = tris(FRONT_MASK_ID, quality, 'tray');
  const recess = on(mask, 'recess');
  const door = recess.filter((tri) => tri.points.every((point) => point[2] > 0));
  const flat = door.filter((tri) => tri.points.every(([x]) => Math.abs(x - tray.floorXMm) < 0.002));

  it('маска замкнута, обшивка вокруг ниши та же, что у воронки', () => {
    expect(openEdges(mask)).toBe(0);
    const funnel = tris(FRONT_MASK_ID, quality, 'funnel');
    const skin = (all: readonly Tri[]): Tri[] =>
      all.filter((tri) => tri.surface !== 'recess' && tri.surface !== 'recess-back');
    expect(print(skin(mask))).toBe(print(skin(funnel)));
  });

  it('дно плоское, поперёк оси фары, и выходит из-под ободка', () => {
    const { floor } = tray;
    expect(span(recess, 0)[0]).toBeCloseTo(tray.floorXMm, 2);
    const [z0, z1] = span(flat, 2);
    const [y0, y1] = span(flat, 1);
    expect(z0).toBeCloseTo(floor.z[0], 2);
    expect(z1).toBeCloseTo(floor.z[1], 2);
    expect(y0).toBeCloseTo(floor.y[0], 2);
    expect(y1).toBeCloseTo(floor.y[1], 2);
    // The floor shows on both sides of the bezel at the height of the lamp.
    expect(centreZ - headlamp.bezelMm / 2 - z0).toBeGreaterThan(15);
    expect(z1 - centreZ - headlamp.bezelMm / 2).toBeGreaterThan(15);
    // The opening under the lamp stays behind its can.
    const hole = Math.min(
      ...flat.flatMap((tri) => tri.points.map(([, y, z]) => Math.hypot(y - centreY, z - centreZ))),
    );
    expect(hole).toBeCloseTo(headlamp.socketRadiusMm, 2);
    expect(hole).toBeLessThan(headlamp.bezelMm / 2 - 3);
  });

  it('у борта ниша мельче, чем к середине кузова, и нигде не выходит из обшивки', () => {
    const layout = new FrontLayout(quality);
    const lip = ring(recessOpening(layout, 1), layout.density.corner).map(skinFace(layout));
    const depths = lip.map(([x]) => x - tray.floorXMm);
    expect(Math.min(...depths)).toBeGreaterThan(tray.lipRadiusMm + tray.footRadiusMm);
    const level = lip.filter(([, y]) => Math.abs(y - centreY) < 40);
    const outer = Math.max(...level.filter(([, , z]) => z > centreZ).map(([x]) => x));
    const inner = Math.max(...level.filter(([, , z]) => z < centreZ).map(([x]) => x));
    expect(outer - tray.floorXMm).toBeGreaterThan(20);
    expect(outer - tray.floorXMm).toBeLessThan(40);
    expect(inner - tray.floorXMm).toBeGreaterThan(50);
    expect(inner - tray.floorXMm).toBeLessThan(70);
    // No wall stands in front of the highest point of the lip.
    expect(span(door, 0)[1]).toBeLessThanOrEqual(Math.max(...lip.map(([x]) => x)) + 0.002);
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
