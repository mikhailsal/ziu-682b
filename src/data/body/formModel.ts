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
   * Separate the broad shoulder and the tighter roll into the gutter. The two
   * drops add up to 71.3 mm at the same gutter height. At Z 955–1154 mm the
   * section stays within 2 mm of the six drawing ordinates. See 1461072, 651969.
   * The gutter follows the top of the window pillars. The arch is fitted to the drawing.
   */
  roof: {
    apexHeightMm: 2857,
    mainRadiusMm: 6700,
    shoulderDropMm: 52,
    shoulderPower: 10,
    gutterDropMm: 19.3,
    gutterPower: 56,
    gutterHalfWidthMm: 1191,
  },
  /**
   * The only full-width band is between the lower moulding and the sill. On 1503104
   * the two sides draw in below the moulding. The missing bumper exposes both returns.
   * The change above the sill is shallower (1503104, 2078334, tp650917).
   */
  wall: {
    fidelity: 'photo' satisfies Fidelity,
    halfWidthMm: 1250,
    beltHeightMm: 1476,
    skirtShoulderMm: 760,
    skirtDatumMm: 350,
    skirtInsetMm: 42,
  },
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
   * Separate transverse sections of the front cap. Photographs 837876 and 99890 from above,
   * 2078334, 511640 and 882936 from the two sides (docs/acceptance.md, stage 2). The amount
   * of bend between the visible edges is a reconstruction, not a measured glass specification.
   * Lower bow measured at 690 mm half-width. The upper turn starts under the outer seal.
   * returnDatumMm is a grid coordinate used only to distribute stations around the returns.
   */
  frontCap: {
    fidelity: 'photo' satisfies Fidelity,
    bowMm: 10,
    /** Depth at the outer end of the exposed apron, from the silhouettes in 2078334 and 568177. */
    apronDepthMm: 132,
    // Unscaled chord from the flat of the centre post to the 1100 mm station.
    // The pane turns faster beyond it. On 511640 its shoulder hides the distant vertical seal.
    veeDeg: 4.96,
    /** Setback at the outer tangent, measured from the centre nose in the base section. */
    paneDepthMm: 147,
    /** Amplitude of the vertical parabola before trimming the aperture and tapering the wall. */
    paneCrownMm: 19,
    // The return and centre tangent are estimates from the oblique views.
    paneReturnPower: 9.25,
    paneSlope: 0.024,
    // Transition from bent glass to the pressing above the aperture.
    paneBlendMm: [2466, 2604],
    pillarHalfMm: 19,
    returnFromMm: 1222,
    // The shallow central bow turns away just outside the destination box.
    // The width of its exposed side is clearest in 511640, 1236372 and 2078334.
    browBowMm: 6,
    browTurnMm: [620, 730],
    // The tighter turn under the lamp ends tangent to the post (1461072 and 651969).
    browShoulderMm: 1070,
    // The outer sheet starts turning at the corner of the glazing, below
    // the destination box. The centre only changes section above the panes.
    outerBrowStartMm: 2280,
    outerBrowSpanMm: [680, 1155],
    /** The front pressing ends at the side post by the windows (882936, 511640).
     * At the skirt it runs farther aft, to the seam of the plan. */
    postDepthMm: 201,
    /** The drawing shows a 16 mm break under the brow. A shallow change of lean
     * keeps the edge of the panes forward of the slope above the lamps. */
    browReliefMm: 12,
    returnDatumMm: 37,
    // The change from the drawn underbody to the apron is hidden behind the bumper.
    // The exposed panel has just one continuous transition to the glazing.
    tighten: [550, 660],
    glazingTransition: [660, 1350],
    // Estimated fall-off of the pane tangent into the metal panel (2078334/35, 511640).
    sillRunoutMm: 105,
    brow: [2480, 2620],
  },
  /**
   * Where a corner meets the side the drawing shows a crease of about 55°. The machine has a
   * small radius there, so the shell rounds the last millimetres of the corner; the rounded line
   * stays within 10 mm of the drawn crease. Reconstruction by the photographs.
   */
  cornerBlendMm: 30,
  /** The cap seam at the skirt, measured from the end (drawing, side view). */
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
   * Along the side the roof keeps its crease at the gutter, so the radius fades to nothing before
   * the side seam. At the front the roll is still visible above the marker (837876,
   * 1503104, 2078334). The lengths of the fades are inferred from the arc over
   * the marker on 1461072 and 651969 and the rear corner on 884032.
   */
  roofEdge: { fidelity: 'photo' satisfies Fidelity, radiusMm: 30, fadeMm: 120, frontFadeMm: 114 },
  /**
   * Above the belt both ends lean towards the middle of the body: the shift along the body is
   * slope·(y − fromHeight). Straight-line fits of the two profiles of the side view: 3 mm of
   * error at most at the rear. The front also has a smooth change of lean below the brow
   * (frontCap.browReliefMm) where the side view has a 16 mm step.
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
