import type { Pt } from '../../core/curve';
import type { MeshBuilder, Vec3 } from '../../core/meshBuilder';
import type { PartMeshes } from '../../core/partMeshes';
import { slab } from '../../core/sweep';

interface Glyph {
  readonly outline: readonly Pt[];
  readonly holes?: readonly (readonly Pt[])[];
  readonly advance?: number;
}

// The condensed lettering of 1408715. The outlines run in a local plane, with the baseline at
// zero and the cap line at 16. Chamfered corners follow the squared bowls of the painted letters.
const glyphs = {
  Б: {
    outline: [
      [0, 0],
      [7, 0],
      [8.5, 1.5],
      [8.5, 8],
      [7, 9.5],
      [1.7, 9.5],
      [1.7, 14.3],
      [7.3, 14.3],
      [7.3, 16],
      [0, 16],
    ],
    holes: [
      [
        [1.7, 1.7],
        [6.2, 1.7],
        [6.8, 2.3],
        [6.8, 7.2],
        [6.2, 7.8],
        [1.7, 7.8],
      ],
    ],
  },
  С: {
    outline: [
      [1.6, 0],
      [5.9, 0],
      [7.5, 1.6],
      [7.5, 4.1],
      [5.8, 4.1],
      [5.8, 2.2],
      [5.3, 1.7],
      [2.2, 1.7],
      [1.7, 2.2],
      [1.7, 13.8],
      [2.2, 14.3],
      [5.3, 14.3],
      [5.8, 13.8],
      [5.8, 12],
      [7.5, 12],
      [7.5, 14.4],
      [5.9, 16],
      [1.6, 16],
      [0, 14.4],
      [0, 1.6],
    ],
    advance: 11.8,
  },
  А: {
    outline: [
      [0, 0],
      [1.8, 0],
      [2.6, 4.2],
      [6, 4.2],
      [6.8, 0],
      [8.6, 0],
      [5.4, 16],
      [3.2, 16],
    ],
    holes: [
      [
        [2.9, 5.9],
        [5.7, 5.9],
        [4.3, 13.3],
      ],
    ],
    advance: 12.8,
  },
  Д: {
    outline: [
      [0, -1.6],
      [1.6, -1.6],
      [1.6, 0],
      [7.7, 0],
      [7.7, -1.6],
      [9.3, -1.6],
      [9.3, 1.7],
      [8.4, 1.7],
      [8.4, 16],
      [3, 16],
      [1.4, 1.7],
      [0, 1.7],
    ],
    holes: [
      [
        [3.1, 1.9],
        [6.7, 1.9],
        [6.7, 14.3],
        [4.5, 14.3],
      ],
    ],
    advance: 13.6,
  },
  О: {
    outline: [
      [1.6, 0],
      [6.1, 0],
      [7.7, 1.6],
      [7.7, 14.4],
      [6.1, 16],
      [1.6, 16],
      [0, 14.4],
      [0, 1.6],
    ],
    holes: [
      [
        [2.2, 1.7],
        [5.5, 1.7],
        [6, 2.2],
        [6, 13.8],
        [5.5, 14.3],
        [2.2, 14.3],
        [1.7, 13.8],
        [1.7, 2.2],
      ],
    ],
    advance: 12,
  },
  В: {
    outline: [
      [0, 0],
      [6.6, 0],
      [8.1, 1.5],
      [8.1, 7],
      [6.9, 8.3],
      [7.7, 9.4],
      [7.7, 14.5],
      [6.2, 16],
      [0, 16],
    ],
    holes: [
      [
        [1.7, 1.7],
        [5.9, 1.7],
        [6.4, 2.2],
        [6.4, 6.8],
        [5.9, 7.3],
        [1.7, 7.3],
      ],
      [
        [1.7, 9],
        [5.5, 9],
        [6, 9.5],
        [6, 13.8],
        [5.5, 14.3],
        [1.7, 14.3],
      ],
    ],
    advance: 12.4,
  },
  Е: {
    outline: [
      [0, 0],
      [7.3, 0],
      [7.3, 1.7],
      [1.7, 1.7],
      [1.7, 7.4],
      [6.2, 7.4],
      [6.2, 9.1],
      [1.7, 9.1],
      [1.7, 14.3],
      [7.3, 14.3],
      [7.3, 16],
      [0, 16],
    ],
    advance: 11.6,
  },
  К: {
    outline: [
      [0, 0],
      [1.7, 0],
      [1.7, 7.2],
      [2.7, 7.2],
      [6.6, 0],
      [8.5, 0],
      [4.1, 8.3],
      [8.2, 16],
      [6.3, 16],
      [2.7, 9],
      [1.7, 9],
      [1.7, 16],
      [0, 16],
    ],
    advance: 12.8,
  },
  Л: {
    outline: [
      [0, 0],
      [1.8, 0],
      [4.1, 14.3],
      [6.4, 14.3],
      [6.4, 0],
      [8.1, 0],
      [8.1, 16],
      [2.7, 16],
    ],
    advance: 12.4,
  },
  Ь: {
    outline: [
      [0, 0],
      [6.5, 0],
      [8, 1.5],
      [8, 7.4],
      [6.5, 8.9],
      [1.7, 8.9],
      [1.7, 16],
      [0, 16],
    ],
    holes: [
      [
        [1.7, 1.7],
        [5.8, 1.7],
        [6.3, 2.2],
        [6.3, 6.7],
        [5.8, 7.2],
        [1.7, 7.2],
      ],
    ],
    advance: 12.3,
  },
  Ц: {
    outline: [
      [0, 0],
      [7.3, 0],
      [7.3, -1.6],
      [8.9, -1.6],
      [8.9, 1.7],
      [7.7, 1.7],
      [7.7, 16],
      [6, 16],
      [6, 1.7],
      [1.7, 1.7],
      [1.7, 16],
      [0, 16],
    ],
    advance: 13.2,
  },
} satisfies Record<string, Glyph>;

type DestinationLetter = Exclude<keyof typeof glyphs, 'Б'>;

const RELIEF_MM = 0.35;
const BASE_DEPTH_MM = 0.15;

function extrude(mesh: MeshBuilder, glyph: Glyph, boardX: number, locate: (point: Pt) => Pt): void {
  const place =
    (x: number) =>
    (point: Pt): Vec3 => {
      const [z, y] = locate(point);
      return [x, y, z];
    };
  slab(
    mesh,
    glyph.outline,
    glyph.holes ?? [],
    place(boardX + RELIEF_MM),
    place(boardX - BASE_DEPTH_MM),
  );
}

function addDestination(
  mesh: MeshBuilder,
  boardX: number,
  line: readonly DestinationLetter[],
  startZ: number,
  baseline: number,
): void {
  const widthScale = 4.25;
  const heightScale = 4.15;
  let left = startZ;
  for (const letter of line) {
    const glyph = glyphs[letter];
    extrude(mesh, glyph, boardX, ([u, v]) => [
      left - widthScale * u + 0.35 * v,
      baseline + heightScale * v,
    ]);
    left -= widthScale * glyph.advance;
  }
}

export function addRouteLettering(meshes: PartMeshes, boardX: number): void {
  const mesh = meshes.mesh('lettering', 'rubber');
  // Seen from the front, the lettering runs from positive z towards negative z.
  extrude(mesh, glyphs.Б, boardX, ([u, v]) => [467 - 8.5 * u + 1.75 * v, 2565 + 9.25 * v]);
  addDestination(mesh, boardX, ['С', 'А', 'Д', 'О', 'В', 'О', 'Е'], 323, 2643);
  addDestination(mesh, boardX, ['К', 'О', 'Л', 'Ь', 'Ц', 'О'], 310, 2565);
}
