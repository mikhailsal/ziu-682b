// The smooth shape of the body shell fitted to the digitized points of formCurves.ts, and the
// numbers the form tests work with (plan, sections 7.1 and 12.4). Points read from a raster carry
// half a pixel of noise, about 3 mm: a surface drawn straight through them would ripple. So the
// roof and the corners are least-squares fits; the outline test then holds the fitted surface to
// the digitized points within the tolerance of the digitization.
import type { Fidelity } from '../core/quantity';

/** A named surface of the shell: the smoothness test works inside one surface at a time. */
export const SHELL_SURFACES = {
  roof: 'Крыша',
  'side-right': 'Правая боковина',
  'side-left': 'Левая боковина',
  front: 'Лобовая часть с углами',
  'front-sill': 'Подоконная полка лобовой части',
  rear: 'Задняя часть с углами',
  bottom: 'Низ: замыкание тела по кромке юбки',
} as const;
export type ShellSurfaceId = keyof typeof SHELL_SURFACES;

/**
 * The only lines where the shell may have a crease: seams between its named surfaces. The roof
 * meets the two end caps without one: that edge is rounded (`shellForm.roofEdge`).
 */
export const SHELL_CREASES: readonly {
  readonly id: string;
  readonly title: string;
  readonly between: readonly [ShellSurfaceId, ShellSurfaceId];
}[] = [
  {
    id: 'gutter-right',
    title: 'Жёлоб: стык крыши с правой боковиной',
    between: ['roof', 'side-right'],
  },
  {
    id: 'gutter-left',
    title: 'Жёлоб: стык крыши с левой боковиной',
    between: ['roof', 'side-left'],
  },
  {
    id: 'front-right',
    title: 'Стык лобовой части с правой боковиной',
    between: ['front', 'side-right'],
  },
  {
    id: 'front-left',
    title: 'Стык лобовой части с левой боковиной',
    between: ['front', 'side-left'],
  },
  {
    id: 'rear-right',
    title: 'Стык задней части с правой боковиной',
    between: ['rear', 'side-right'],
  },
  { id: 'rear-left', title: 'Стык задней части с левой боковиной', between: ['rear', 'side-left'] },
  { id: 'skirt-right', title: 'Нижняя кромка правой боковины', between: ['side-right', 'bottom'] },
  { id: 'skirt-left', title: 'Нижняя кромка левой боковины', between: ['side-left', 'bottom'] },
  { id: 'skirt-front', title: 'Нижняя кромка лобовой части', between: ['front', 'bottom'] },
  {
    id: 'sill-outer',
    title: 'Наружная кромка подоконной полки: над поясным молдингом',
    between: ['front', 'front-sill'],
  },
  {
    id: 'sill-inner',
    title: 'Внутренняя кромка подоконной полки: под стёклами',
    between: ['front-sill', 'front'],
  },
  { id: 'skirt-rear', title: 'Нижняя кромка задней части', between: ['rear', 'bottom'] },
];

/** An end of the body in plan: a flat middle and two convex corners that run into the sides. */
export interface ShellEnd {
  /** Where the end stands along the body below the belt, millimetres from the rear axle. */
  readonly xMm: number;
  /** Half-width of the flat middle of the end. */
  readonly flatHalfWidthMm: number;
  /** How far the corner falls back at the distance d from the flat middle: c2·d² + c3·d³ + c4·d⁴. */
  readonly depth: readonly [number, number, number];
}

export const shellForm = {
  fidelity: 'drawing' satisfies Fidelity,
  /**
   * The roof in cross-section, the same along the whole body:
   * y(z) = apex − z² / (2·mainRadius) − shoulderDrop·(|z| / gutterHalfWidth)^shoulderPower.
   * The fit leaves 0,9 mm of root-mean-square error on the 17 points of the roof, 1,7 mm at most.
   */
  roof: {
    apexHeightMm: 2857,
    mainRadiusMm: 6700,
    shoulderDropMm: 71.3,
    shoulderPower: 12,
    gutterHalfWidthMm: 1200,
  },
  /** The side: vertical up to the belt, then a straight lean inwards up to the gutter. */
  wall: { halfWidthMm: 1250, beltHeightMm: 1514 },
  /** Fits of the plan corners: 0,6 and 0,7 mm of root-mean-square error, 1,7 mm at most. */
  rear: {
    xMm: -3402,
    flatHalfWidthMm: 695,
    depth: [6.8784e-4, -3.6767e-7, 3.8236e-10],
  } satisfies ShellEnd,
  front: {
    xMm: 8307,
    flatHalfWidthMm: 690,
    depth: [7.431e-4, -6.1074e-7, 6.4248e-10],
  } satisfies ShellEnd,
  /**
   * The front cap as the photographs show it, where they differ from the drawn plan (owner's remark
   * of 11 December 2026, docs/acceptance.md; open questions front-cap-bow, front-windscreen-vee,
   * front-corner-flare). The drawn plan contour is the outline at the height of the bumper: seen
   * from above (441163, 837876) the line over the bumper keeps it, while the belt moulding runs
   * straight almost to the side, and the two panes stand each in its own plane, the middle pillar
   * foremost. So the cap changes with the height:
   * - the middle is bowed, not flat: `bowMm` at the edge of the drawn flat middle. The photographs
   *   bound the bow (8 mm on one, 10-20 mm on the other); the owner states there is no flat part.
   *   Over `bowFadeMm` past the middle the bow dies out into the corner of the drawn contour, and
   *   levels out into a straight wall at the belt;
   * - from `tighten[0]` (the lower edge of the mask) to `tighten[1]` (the belt moulding) the
   *   corner draws in from the drawn curve. At the belt the wall is straight past the bow, turns
   *   `beltSweepDeg` on its way to the corner and ends in a corner of `beltCornerRadiusMm`. The
   *   photographs show only that this corner is much tighter than the one at the bumper (a pixel
   *   of them is 22-30 mm of depth), so the sweep and the radius are estimates;
   * - beside the panes the corner has `cornerRadiusMm`: the seal of a pane ends 28 mm from the
   *   side on the front view;
   * - at `sillMm`, the top of the belt moulding, the wall steps back onto the panes over a level
   *   sill that widens to the corners. The chord of each pane is turned `veeDeg` about the
   *   vertical (4,3° and 5,7° on the two photographs; the side view of the drawing gives 9,5°)
   *   and the pane runs into the middle pillar over twice `pillarHalfMm`;
   * - the panes are bent (book p. 8: «гнутые ветровые стёкла»), and the owner reads from the
   *   photographs that they stand a little convex against the body. A pane is bent across only,
   *   its middle `paneBendMm` out of the chord between its edges, and the wall round it follows
   *   it. No photograph measures the bend: an estimate;
   * - from `brow[0]` to `brow[1]`, above the panes, the corner opens to `roofCornerRadiusMm`: the
   *   corner of the roof seen from above, an estimate.
   */
  frontCap: {
    fidelity: 'photo' satisfies Fidelity,
    bowMm: 8,
    bowFadeMm: 300,
    veeDeg: 5,
    pillarHalfMm: 20,
    paneBendMm: 15,
    beltSweepDeg: 15,
    beltCornerRadiusMm: 34,
    cornerRadiusMm: 28,
    roofCornerRadiusMm: 50,
    tighten: [672, 1417],
    sillMm: 1467,
    brow: [2500, 2620],
  },
  /**
   * Where a corner meets the side the drawing shows a crease of about 55°. The machine has a
   * small radius there, so the shell rounds the last millimetres of the corner; the rounded line
   * stays within 10 mm of the drawn crease. Reconstruction by the photographs.
   */
  cornerBlendMm: 30,
  /** The seam of the end cap with the side, measured from the end (drawing, side view). */
  capSeamMm: 240,
  /**
   * The edge where the roof meets an end cap. The drawing gives it as one line and hides its
   * profile behind the route indicator and the rear visor, so the radius is read from the
   * photographs (docs/acceptance.md, «Замечания к облику»): seen from above the edge of the front
   * is a line no wider than 40 mm (568177, 837876), seen from the road the front is evenly lit up
   * to its outline (631787, 882936), and the rear has a lit band of 20–30 mm at its top (884032).
   * That is 15–40 mm at the front and 30–50 mm at the rear; one radius is taken for both. It
   * takes 12 mm off the drawn corner, less than the tolerance of the digitization, so the outline
   * still agrees with the drawing.
   * Along the side the roof keeps its crease at the gutter, so the radius fades to nothing over
   * `fadeMm` of the plan contour before the seam of the cap.
   */
  roofEdge: { fidelity: 'photo' satisfies Fidelity, radiusMm: 30, fadeMm: 120 },
  /**
   * Above the belt both ends lean towards the middle of the body: the shift along the body is
   * slope·(y − fromHeight). Straight-line fits of the two profiles of the side view: 3 mm of
   * error at most at the rear, 8 mm at the front, where the 16 mm step under the brow of the
   * windscreen is smoothed out until the front is finished in detail.
   */
  lean: {
    rear: { fromHeightMm: 1481, slope: 0.0287 },
    front: { fromHeightMm: 1383, slope: -0.0348 },
  },
} as const;

/** Keys match the quality levels of the model layer. */
export type FormQuality = 'high' | 'medium' | 'mobile';

/** The greatest angle between the normals of neighbouring faces inside one named surface. */
export const SMOOTHNESS_LIMIT_DEG: Readonly<Record<FormQuality, number>> = {
  high: 10,
  medium: 16,
  mobile: 26,
};

/** How far a vertex of a lighter level, and later of the finished skin, may stand from the reference surface. */
export const REFERENCE_TOLERANCE_MM: Readonly<Record<FormQuality, number>> = {
  high: 1,
  medium: 2,
  mobile: 4,
};

/**
 * Sections where the bend of a surface is measured. The required bend is the bend of the
 * digitized curve less the tolerance of the digitization, so a flat face in place of a curved
 * surface fails. The test also measures the sections half-way between the named ones.
 */
export const SAGITTA_SECTIONS = {
  /** Cross-sections for the roof and the sides, millimetres from the rear axle. */
  stationsMm: [-2400, 0, 2400, 4800, 7200],
  /** Horizontal sections for the front and the rear, millimetres above the road. */
  heightsMm: [600, 1000, 1400, 1800, 2200],
  /**
   * The bend of an end is measured in plan between the points 1100 mm either side of the axis:
   * a flat end with small corner radii has none there.
   */
  endChordHalfWidthMm: 1100,
} as const;
