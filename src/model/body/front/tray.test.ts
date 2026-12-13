// The headlamp recess read as a tray (frontEnd.headlamp.tray): the second reading the stand shows
// beside the model as it stands. Its mouth is a box with small corners; behind the rolled lip the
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
import { wallSection } from './tray';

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
    expect(tray.mouth.y[1] - tray.floor.y[1]).toBeLessThan(radii);
    const line = wallSection(20, 50, 8);
    const steepest = Math.max(...slopes(line));
    expect(steepest).toBeGreaterThan(1.2);
    expect(steepest).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
  });
});

describe.each(QUALITY_LEVELS)('проём лотка, уровень качества %s', (quality) => {
  const mask = tris(FRONT_MASK_ID, quality, 'tray');
  const layout = new FrontLayout(quality);
  const mouth = ring(recessOpening(layout, 1, 'tray'), layout.density.corner);

  it('проём: прямые бока и малые углы, у борта кромка ближе к фаре, чем у воронки', () => {
    expect(openEdges(mask)).toBe(0);
    const { mouth: box, mouthCornerMm: r } = tray;
    const us = mouth.map(([u]) => u);
    const vs = mouth.map(([, v]) => v);
    expect(Math.min(...us)).toBeCloseTo(box.z[0], 6);
    expect(Math.max(...us)).toBeCloseTo(box.z[1], 6);
    expect(Math.min(...vs)).toBeCloseTo(box.y[0], 6);
    expect(Math.max(...vs)).toBeCloseTo(box.y[1], 6);
    for (const [u, v] of mouth) {
      const du = Math.max(box.z[0] + r - u, u - (box.z[1] - r), 0);
      const dv = Math.max(box.y[0] + r - v, v - (box.y[1] - r), 0);
      // on a straight side one of the two is the radius and the other nothing
      expect(Math.hypot(du, dv), `${String(u)}, ${String(v)}`).toBeCloseTo(r, 6);
    }
    const funnel = ring(recessOpening(layout, 1), layout.density.corner);
    const widest = (points: readonly (readonly [number, number])[], level: number): number =>
      Math.max(...points.filter(([, v]) => Math.abs(v - level) < 12).map(([u]) => u));
    // the funnel bows: its side has drawn in by the height where the tray still stands straight
    expect(widest(mouth, centreY + 90)).toBeCloseTo(box.z[1], 6);
    expect(widest(funnel, centreY + 90)).toBeLessThan(headlamp.recess.z[1] - 3);
    expect(box.z[1]).toBeLessThan(headlamp.recess.z[1]);
  });

  it('обшивка вокруг проёма и кромка крыши строятся по сетке того же прочтения', () => {
    // the skin is cut to this mouth: every point of its rounded corners is a vertex of the skin
    const { mouth: box, mouthCornerMm: r } = tray;
    const skin = on(mask, 'skin-lower').flatMap((tri) => tri.points);
    const corners = mouth.filter(
      ([u, v]) =>
        (u < box.z[0] + r - 1 || u > box.z[1] - r + 1) &&
        (v < box.y[0] + r - 1 || v > box.y[1] - r + 1),
    );
    expect(corners.length).toBeGreaterThanOrEqual(4);
    for (const [x, y, z] of corners.map(skinFace(layout, 0, 'tray'))) {
      const near = Math.min(...skin.map((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z)));
      expect(near).toBeLessThan(0.1);
    }
    const vertices = (all: readonly Tri[]) =>
      new Set(all.flatMap((tri) => tri.points.map((p) => p.join(','))));
    const upper = vertices(on(mask, 'skin-upper'));
    const roof = vertices(on(partTriangles(frontBackdropOf('tray')(quality)), 'roof'));
    for (const run of skinGrid(layout, 'tray').runs) {
      const point = layout.surface
        .crown(run, 1)
        .map((v) => Math.fround(Math.round(v * 1000) / 1e6) * 1000)
        .join(',');
      expect(upper.has(point), point).toBe(true);
      expect(roof.has(point), point).toBe(true);
    }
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
    expect(z0).toBeGreaterThanOrEqual(tray.mouth.z[0] - 0.01);
    expect(z1).toBeLessThanOrEqual(tray.mouth.z[1] + 0.01);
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
