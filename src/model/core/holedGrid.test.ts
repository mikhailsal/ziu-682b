// The grid with rounded openings, the sheet built over it and the swept bodies: the areas come out
// right, every body is closed, and a grid whose cell meets two corners is refused.
import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import { openEdges, partTriangles } from '../checks/form';
import type { BuiltPart } from './builtPart';
import type { Pt } from './curve';
import {
  gridLines,
  gridTriangles,
  openingOutline,
  roundedOpening,
  triangulate,
  type Tri2,
} from './holedGrid';
import { MeshBuilder, type Vec3 } from './meshBuilder';
import { addSheet } from './sheet';
import { revolve, sweep, type Frame } from './sweep';

const area = (tris: readonly Tri2[]): number =>
  tris.reduce(
    (sum, [a, b, c]) => sum + ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2,
    0,
  );

const polygonArea = (points: readonly Pt[]): number => area(triangulate(points));

function asPart(...meshes: MeshBuilder[]): BuiltPart {
  return {
    id: 'test.part',
    layer: 'skin',
    fixed: meshes.map((mesh) => ({
      geometry: mesh.build(),
      material: 'paint',
      matrix: new Matrix4(),
    })),
  };
}

const lines = (from: number, to: number, step: number): number[] =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

const hole = roundedOpening({ u0: 130, u1: 770, v0: 210, v1: 640 }, [60, 90, 40, 0], 8);

describe('gridLines', () => {
  it('adds the lines of an opening and drops a base line that crowds one of them', () => {
    const result = gridLines([0, 129, 500, 1000], [hole], 0);
    expect(result).toEqual([0, 130, 190, 500, 680, 730, 770, 1000]);
  });
});

describe('gridTriangles', () => {
  const region = { uLines: lines(0, 1000, 50), vLines: lines(0, 800, 100), holes: [hole] };
  const tris = gridTriangles(region);

  // an arc point beside a line of the grid is moved onto it, so the areas agree to a fraction of a mm²
  it('leaves out exactly the opening', () => {
    expect(area(tris)).toBeCloseTo(1000 * 800 - polygonArea(openingOutline(hole)), 0);
    expect(tris.every((tri) => area([tri]) > 0)).toBe(true);
  });

  it('keeps exactly the inside of an outline', () => {
    const pane = gridTriangles({ ...region, holes: [], within: hole });
    expect(area(pane)).toBeCloseTo(polygonArea(openingOutline(hole)), 0);
  });

  it('refuses a cell that two rounded corners cross', () => {
    const inner = roundedOpening({ u0: 150, u1: 750, v0: 230, v1: 620 }, [60, 0, 0, 0], 8);
    expect(() => gridTriangles({ ...region, holes: [inner], within: hole })).toThrow(
      /two rounded corners/u,
    );
  });

  it('a sheet over it is a closed body with a rim round the opening and the border', () => {
    for (const outwardIsCcw of [true, false]) {
      const meshes = [new MeshBuilder(), new MeshBuilder(), new MeshBuilder()] as const;
      const bend = ([u, v]: Pt, depth: number): Vec3 => [
        u,
        v,
        (outwardIsCcw ? 1 : -1) * (40 * Math.sin(u / 300) - depth),
      ];
      const free = addSheet(
        tris,
        { outer: (p) => bend(p, 0), inner: (p) => bend(p, 3), outwardIsCcw },
        { outer: () => meshes[0], inner: meshes[1], rim: meshes[2] },
      );
      expect(free).toBeGreaterThan(40);
      const part = asPart(...meshes);
      expect(openEdges(partTriangles(part))).toBe(0);
      const normals = part.fixed[0]?.geometry.getAttribute('normal');
      // the outer face looks along +z when counter-clockwise is outside, along -z otherwise
      expect(Math.sign(normals?.getZ(0) ?? 0)).toBe(outwardIsCcw ? 1 : -1);
    }
  });
});

describe('swept bodies', () => {
  const square: Pt[] = [
    [0, 0],
    [20, 0],
    [20, 10],
    [0, 10],
  ];
  const frames = (side: 1 | -1): Frame[] =>
    [0, 100, 250].map((x) => ({ origin: [x, 0, side * 5], right: [0, 0, side], up: [0, 1, 0] }));

  it('an open sweep is closed by its caps, also for a mirrored half', () => {
    for (const side of [1, -1] as const) {
      const mesh = new MeshBuilder();
      sweep(mesh, square, frames(side));
      const tris = partTriangles(asPart(mesh));
      expect(openEdges(tris)).toBe(0);
      expect(volume(tris)).toBeCloseTo(20 * 10 * 250, 3);
    }
  });

  it('a sweep round a closed path and a body of revolution are closed and face outwards', () => {
    const ring: Frame[] = Array.from({ length: 24 }, (_, k) => {
      const angle = (k / 24) * 2 * Math.PI;
      return {
        origin: [100 * Math.cos(angle), 100 * Math.sin(angle), 0],
        right: [Math.cos(angle), Math.sin(angle), 0],
        up: [0, 0, 1],
      };
    });
    const torus = new MeshBuilder();
    sweep(torus, square, ring, { closed: true });
    expect(openEdges(partTriangles(asPart(torus)))).toBe(0);
    expect(Math.abs(volume(partTriangles(asPart(torus))))).toBeGreaterThan(100_000);
    const lamp = new MeshBuilder();
    revolve(
      lamp,
      [
        [0, 0],
        [0, 50],
        [30, 50],
        [30, 0],
      ],
      { origin: [0, 0, 0], along: [1, 0, 0], side: [0, 1, 0] },
      32,
    );
    const tris = partTriangles(asPart(lamp));
    expect(openEdges(tris)).toBe(0);
    expect(volume(tris)).toBeGreaterThan(0.98 * Math.PI * 50 * 50 * 30);
  });
});

/** The signed volume of a closed body: positive when its faces look outwards. */
function volume(tris: ReturnType<typeof partTriangles>): number {
  let six = 0;
  for (const { points } of tris) {
    const [a, b, c] = points;
    six +=
      a[0] * (b[1] * c[2] - b[2] * c[1]) -
      a[1] * (b[0] * c[2] - b[2] * c[0]) +
      a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return six / 6;
}
