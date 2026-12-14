// What the front end is built from (task К.3, part two): the numbers of the parts of the stage
// «отделка лобовой части», millimetres. Across the body the reference is the half-width
// at the belt. The skirt and the tops of the windows narrow with the body. The class says where a number
// comes from: the drawing [Ч] (frontFeatures.ts), the book, a photograph or the executor's guess.
import type { Fidelity } from '../core/quantity';

interface Box {
  readonly z: readonly [number, number];
  readonly y: readonly [number, number];
}

/**
 * The two readings of the headlamp recess the stand can show: `funnel` is the model as it stands,
 * `tray` the reading of frontEnd.headlamp.tray. One of them goes when the owner has chosen.
 */
export const NICHE_FORMS = ['funnel', 'tray'] as const;
export type NicheForm = (typeof NICHE_FORMS)[number];

const drawing = 'drawing' satisfies Fidelity;
const photo = 'photo' satisfies Fidelity;

// The lower bead determines the colour break on 1408715. Clearance under the
// seal and the short ends at the posts are read from 882936, 511640 and 2078334.
const beltMoulding = { fidelity: photo, y: [1407, 1451], proudMm: 15, endXMm: 8130 } as const;

export const frontEnd = {
  mask: {
    fidelity: photo,
    // Lip over the bumper, 12 mm below the drawing (1503104, 2078334/35, 2113247).
    // Behind the ends the two cheeks continue down to the skirt.
    bottomMm: 660,
    sheetMm: 1,
    /** The colour changes at the lower edge of the belt moulding (Moscow № 4004, 1408715). */
    paintSplitMm: beltMoulding.y[0],
  },
  windscreen: {
    fidelity: photo,
    /**
     * The outer line of the rubber seal of the door-side pane, from the front view adjusted
     * at the top and the outer post by 837876, 882936 and 511640.
     * The side view draws its rear edge 200–230 mm from the end of the body, which answers to
     * panes turned 9.5° in plan. The full chord to the post is about 7° (shellForm.frontCap). Of the side
     * view only the front edge is compared (open question front-windscreen-vee).
     */
    seal: { z: [19, 1237], y: [1476, 2466] } satisfies Box,
    // Above each outer corner the top edge climbs towards the marker.
    // The sign still clears the rubber on both overhead views, 837876 and 441163.
    outerRiseMm: 7,
    riseSpanMm: [160, 1110],
    /** Corner radii of the seal line, top and bottom, about 100–150 mm on the photographs. */
    cornerTopMm: 106,
    cornerBottomMm: 120,
    sealWidthMm: 22,
    /** How far the seal stands out of the skin and how deep the glass sits: a guess. */
    sealProudMm: 4,
    glassInsetMm: 5,
    /** Tempered glass «сталинит», book p. 8. */
    glassMm: 5,
  },
  beltMoulding,
  // The short rubbing strip over the bend of the skirt (1503104, 2078334, 511640).
  skirtMoulding: { fidelity: photo, heightMm: 42, proudMm: 16, endGapMm: 12 },
  /** The grip is on the lower half of the post on № 425 and № 4004. Projection estimated. */
  grip: { fidelity: photo, baseY: 1780, heightMm: 192, projectionMm: 55, tubeMm: 16 },
  emblem: {
    /** The disc is 153 mm on the drawing and 115–145 mm on the photographs: the photograph rules. */
    fidelity: photo,
    centreY: 1255,
    discMm: 130,
    /** The streak across the disc, from the door side up to the other side, [z, y]. */
    bar: [143, 1182, -153, 1280],
    barWidthMm: 20,
    thickMm: 5,
  },
  headlamp: {
    // Camera fits of the two rims on 2078334, 2078335, 1408715, 1236372 and
    // the remaining scans. [Ч] puts the centres 10.5 mm farther from the axis.
    fidelity: photo,
    centre: [768, 958],
    // The rim nearly fills the height of the mouth on 2078334, 511640 and 1236372.
    recess: { z: [598, 938], y: [829, 1087] } satisfies Box,
    // The ends of the mouth bow out at mid-height. Cubic control points for
    // one quarter, from the side tangent towards the horizontal lip ([Ч], 1503104, 1897121).
    shoulder: [
      [0, 12],
      [0, 113],
      [10, 129],
      [89, 129],
    ],
    // Only the narrow land hidden by the bezel is perpendicular to the lamp axis.
    // The exposed pressing runs all the way to that circle (2078334, 511640, 1236372).
    guideZMm: 778.5,
    drawGuideMm: [138, 116],
    // Estimated fraction of the rise corresponding to the fine line in [Ч].
    innerRise: 0.2,
    seatRadiusMm: 104,
    seatXMm: 8250,
    /** Clearance for the back of the lamp under its bezel, reconstructed. */
    socketRadiusMm: 84,
    bezelMm: 215,
    /** The lens of the ФГ-122 lamp is 170 mm by the book; the drawing gives 172. */
    lensMm: 170,
    /**
     * A second reading of the same pressing, shown beside the first for the owner to choose
     * (remark of 13 December 2026): a tray with a flat floor square to the lamp axis. The lamp
     * stands on the floor as a black can; its flank is seen on 2078334, 2078335 and 511640.
     */
    tray: {
      // 511640 looks along the panel: the black flank ends 36–49 mm behind the edge of the
      // glass. The shadows of the lip and of the lamp on 1461072 and 1236372 ask for a floor
      // 25–40 mm behind the lip at the side of the body. Within 8 mm. The owner finds the recess
      // a little deeper on the photographs than at 8232 (fourth remark of 14 December 2026):
      // the floor is taken 5 mm farther back, 34 mm behind the lip at the side of the body.
      floorXMm: 8227,
      // The mouth is 6 mm wider at each side than `recess`: the owner finds it a little wider
      // on the photographs, twice (fourth and sixth remarks of 14 December 2026; 3 mm at each
      // side were taken after the first). Across mid-height, between the edges the eye finds,
      // the mouth is 0–1.6 % wider on 2078334, 2078335 and 1461072 than the mouth of `recess`
      // on the model drawn from the camera of each, 1.1 % or 4 mm on average; an edge is found
      // within 5 mm, so the 12 mm taken are the owner's eye inside that error. The height
      // shows no difference.
      mouthBox: { z: [592, 944], y: [829, 1087] } satisfies Box,
      // The mouth has another outline than `shoulder`: its sides have no
      // straight part (remark of the owner of 14 December 2026). On the closest photograph of a
      // recess, 1897121 (№ 161, 1.5 mm to the pixel, the half towards the middle of the body),
      // the traced lip is an arc down each half of the side and a corner of 40–46 mm; from the
      // corner the top and the bottom gain their last 1.5 mm over some 45 mm. The outline of
      // `shoulder`, straight within a millimetre over the middle 100 mm, is 1.7 mm off that lip
      // on average and 7.5 mm at the worst. A mouth with straight sides and corners of 28 mm,
      // tried on 13 December 2026, stood up to 15 mm off it.
      //
      // The two halves of a side meet at mid-height in a slight break, which the owner sees on
      // some photographs (second remark of 14 December 2026). The trace does not tell a break
      // from none: halves that lean 0° to 5° from the upright there, with arcs of 300 mm to
      // 1200 mm, all keep 1.0 mm off the lip on average. A lean of 3° is taken, with the arc
      // of 500 mm that goes with it: 3.3 mm off the lip at the worst.
      //
      // The arc leaves the side where the outline of `shoulder` does, 12 mm off mid-height, and
      // the top is reached where that one reaches it.
      mouth: { sideRadiusMm: 500, breakDeg: 3, cornerRadiusMm: 40, lipRiseMm: 1.5 },
      // Where the walls have run out into the floor, from the brightness across a side wall
      // less the shift of the floor behind the lip in each frame. Towards the middle of the body
      // the wall is 51–56 mm from its first slope to the lip (1461072 in the sun, 2078334 in the
      // shade); on 1461072 it brightens over the first 23 mm and is evenly bright over the other
      // 27, a wide fillet under a steep wall. At the side of the body it is about 40 mm
      // (2078335). Within 8 mm. On 1897121 the shade fades towards the lamp over 50–65 mm with no
      // line where it ends. The fine line of [Ч] is 44 mm from the lip at the sides and touches
      // the bezel above and below.
      //
      // The flat part is there, but not so soon after the lip, and it is smaller than first
      // made (third remark of the owner of 14 December 2026), and a little smaller again
      // (fifth remark of that day). The side walls are 63 mm and 57 mm now. At the side of the
      // body that is past the 40 mm measured: the brightness finds the end of the steep part
      // of a wall and misses the shallow run of its fillet into the floor, so the eye of the
      // owner is followed. A strip of 5 mm and of 11 mm of the floor is left beside the bezel.
      //
      // The corners of the floor are wide: [Ч] draws the inner line with corners of 56 mm, and
      // on 1461072 the lit wall turns the lower corner on a wide curve. The round shadow of the
      // lamp on that frame still lies on a flat floor 20–25 mm beyond the rim, towards the
      // corner. The rim of № 105 is 0.72 of the height of the mouth on both lamps, about
      // 186 mm, and not the 215 mm of `bezelMm`: the flat reaches 113–118 mm from the centre of
      // the lamp there, within a pixel of 5 mm. The floor reaches 125 mm. A corner of 60 mm
      // left 134 mm, and the corner of 10 mm first taken from the width of the shadow of the
      // lip, 156 mm.
      floor: { z: [655, 887], y: [849, 1066] } satisfies Box,
      floorCornerMm: 75,
      // The upper lip is a line one or two pixels wide on 2078334 (3 mm to the pixel). The sides
      // roll in over 10–15 mm and the walls run into the floor without a line (1897121, 2078335;
      // remarks of the owner of 13 and 14 December 2026). Both radii are estimates; a wall
      // narrower than the two together keeps their proportion.
      lipRadiusMm: 14,
      footRadiusMm: 46,
    },
  },
  route: {
    fidelity: drawing,
    /** The lip and its junction with the header are estimated from 511640 and 1236372. */
    lipFidelity: photo,
    housingHalfMm: 634,
    housingBottomMm: 2502,
    housingCornerMm: 36,
    /**
     * The sides stand straight up to the shoulder; from there a wide corner, this far across,
     * runs into the line of the roof.
     */
    housingShoulderMm: 2750,
    housingTopCornerMm: 68,
    /** The face of the box along the body, side view. */
    faceXMm: 8315,
    /** Radius of the exposed edge around the flat front of the pressing. */
    lipRadiusMm: 7,
    /** The lower roll is shallower than it is deep (837876, 441163, 511640). */
    lowerRollMm: [28, 16],
    /** The lip rolls over into the arched top above the flat sign. */
    upperRollMm: [12, 10],
    /** Overlap at the joint with the curved header, estimated from 511640. */
    lowerLapMm: 7,
    frame: { z: [-618, 618], y: [2523, 2793] } satisfies Box,
    frameCornerMm: 28,
    window: { z: [-600, 600], y: [2541, 2775] } satisfies Box,
    windowCornerMm: 16,
  },
  bumper: {
    fidelity: drawing,
    /** How far the crease of the face stands in front of the wall; the printed size is 67. */
    reachMm: 64,
    /**
     * Half the width at the crease. The drawing shows the sides of the face straight at 1227 mm
     * in the front view and the face leaning back from the crease in the side view; one section
     * swept round the corners cannot do both, so the crease stands 6 mm wider than the drawn
     * line and the edges of the face 12 mm narrower.
     */
    halfWidthMm: 1233,
    /** Estimated on 2078334, 2078335 and 568177. Half-width on the apron where the
     * bumper stops following the skin and turns into a straight end along the side. */
    turn: { fidelity: photo, fromMm: 1160 },
    /** Where the bumper ends on the side, along the body. */
    endXMm: 8096,
    topMm: 655,
    creaseMm: 517,
    bottomMm: 373,
    /** The face leans back from the crease to its upper and lower edge. */
    faceSetbackMm: 16,
    /** The lower flange of the open trough: a guess, the drawing shows the bottom line only. */
    lowerFlangeMm: 60,
    /**
     * The towing hooks under the bumper. № 161 (1897121) shows two from the front, and so does
     * № 408 (1236372): each about 31 px wide for 460 px between centres (48 mm), hanging 105 mm
     * below the bumper at 0.9 of the
     * half-width of the steps, which is 350 mm off the axis. The side view of the drawing has
     * one, at this place along the body and at this height. The side view (1692707, 511640) shows the bore of each
     * eye. The shank slopes back up to the base (book p. 12, fig. 3, item 23).
     */
    tow: { fidelity: photo, centre: [8265, 315], zMm: 350, eyeMm: 95, widthMm: 48, holeMm: 45 },
    step: {
      /** ±482 mm on the drawing, ±390 mm (340–424) on four photographs: the photograph rules. */
      fidelity: photo,
      centreZMm: 390,
      widthMm: 150,
      y: [655, 673],
    },
  },
  /**
   * The lamps of the front end, added to the stage by the owner's remark of 11 December 2026.
   * Each is a box with rounded corners, as on № 161 (1897121) and № 425 (2078334). The sidelight
   * with the turn indicator is about 75 mm high on both photographs against 55 mm on
   * the drawing. Registration against the front windows, sign and headlamps places it about
   * 30 mm lower. The roof markers sit 14 mm lower, 13 mm farther out and turn with the
   * shoulder above the panes (837876, 882936, 2078334 and 511640).
   * The turn repeater lies on the side between the
   * corner and the front door, over the end of the bumper (№ 425; № 326, 427871); the side view
   * of the drawing has a narrow upright line on the corner instead. How far a lamp stands out, its rim
   * and the place of the repeater along the body are estimates; the colour of the lenses is not
   * known (open question front-lamp-lenses). The half-widths of a lamp are those of the wall where
   * it stands, as the front view shows them: they are not narrowed with the body.
   */
  lamps: {
    fidelity: photo,
    // [К], fig. 140. The outside shoulders slope from the fixing bosses.
    // Boss pitch and exposed depth scale as 638/704 and 149/704 of the base.
    // Face width and height are estimated from 2078334, 511640 and 1236372.
    side: {
      z: [667, 859],
      y: [692.5, 767.5],
      proudMm: 50,
      seatMm: 10,
      panelMm: [128, 49],
      // Slight bow of the long edges on 2078334 and 1102398, estimated.
      crownMm: 3,
      screwPitchMm: 174,
      bulbDepthMm: 24,
    },
    marker: {
      // Placement and projected base width from 2078334/35, 1461072 and 651969.
      z: [1004, 1172],
      y: [2527, 2595],
      // [К], pp. 163–164, fig. 139a (front). No dimension lines. Scale the
      // section by the ~180 mm housing: glass depth 169/699, face 448/699,
      // screw spacing 608/699. The depth includes the seat on the curved wall.
      proudMm: 52,
      seatMm: 8,
      panelMm: [116, 48],
      screwPitchMm: 156,
      bulbDepthMm: 24,
    },
    /** On the side wall: its ends along the body and its heights. */
    repeater: { x: [7930, 8050], y: [855, 925], proudMm: 30 },
    cornerMm: 18,
    rimMm: 8,
  },
  mirror: {
    /** The drawing has no mirrors; the book gives the width over them, the rest is photographs. */
    fidelity: photo,
    headMm: [160, 240],
    /** The head is a well rounded rectangle; its back is light on № 175, № 4186 and № 425. */
    headCornerMm: 42,
    headThickMm: 28,
    centreY: 2120,
    /**
     * The clamp on the corner post: height and half-width of the place on the wall below the
     * belt. The tube leaves the middle of the back of the head, runs down `dropMm` and turns to
     * the post. On № 425 (2078334) the clamp is about 110 mm above the pivot.
     */
    clampY: 2230,
    clampZ: 1240,
    tubeMm: 14,
    dropMm: 70,
  },
} as const;
