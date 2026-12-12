// The outlines of the parts of the front end against the lines read from the drawing (plan,
// sections 7.6 and 12.4). Each drawn outline names what of the model it is the outline of; the
// tests and the comparison sheets of the stage read the same pairs from here.
import { frontOutlines, type FrontOutline, type FrontOutlineId } from '../../data/index';
import { FrontLayout } from '../body/front/layout';
import { sightTriangles } from '../body/front/windscreen';
import type { BuiltPart, QualityLevel } from '../core/builtPart';
import type { Pt } from '../core/curve';
import { partTriangles, pointsToOutline, type Deviation, type Tri } from './form';

export interface FrontOutlineCheck {
  readonly outline: FrontOutline;
  /** What of the model the drawn line is the outline of. */
  readonly tris: readonly Tri[];
  /** The drawn points that are compared; the rest are left out for the reason in `left`. */
  readonly points: readonly Pt[];
  /** Whether a point read from the drawing for this outline is compared with the model. */
  readonly compared: (point: Pt) => boolean;
  readonly left?: string;
}

interface Rule {
  readonly surfaces: readonly string[];
  readonly keepTri?: (tri: Tri, all: readonly Tri[]) => boolean;
  readonly keepPoint?: (point: Pt) => boolean;
  readonly left?: string;
}

const doorSide = (tri: Tri): boolean => tri.points.every((point) => point[2] > 0);

/** The floor of a recess is the flat part of it that stands farthest back. */
function onFloor(tri: Tri, all: readonly Tri[]): boolean {
  const back = farthestBack(all);
  return doorSide(tri) && tri.points.every((point) => point[0] < back + 0.01);
}

const backs = new WeakMap<readonly Tri[], number>();

/** The least X of a set of triangles, found once for the set. */
function farthestBack(all: readonly Tri[]): number {
  const known = backs.get(all);
  if (known !== undefined) return known;
  let back = Infinity;
  for (const tri of all) for (const point of tri.points) back = Math.min(back, point[0]);
  backs.set(all, back);
  return back;
}

/**
 * Of the side view of the windscreen only the front edge and what of the upper and lower edges
 * lies before this line is compared: the model has the rear edge of the pane where the
 * photographs put it, not where the side view of the drawing does.
 */
const SIDE_VIEW_FRONT_MM = 8200;

const RULES: Readonly<Record<FrontOutlineId, Rule>> = {
  'windscreen-seal': { surfaces: ['seal'], keepTri: doorSide },
  'windscreen-glass': { surfaces: [] },
  'route-housing': {
    surfaces: ['housing'],
    keepPoint: ([, y]) => y < 2800,
    left: 'верх короба на чертеже не нарисован, его точки поставлены по шагу линий',
  },
  'route-frame': { surfaces: ['frame'] },
  'route-window': { surfaces: ['glass'] },
  'headlamp-recess': { surfaces: ['recess'], keepTri: doorSide },
  'headlamp-floor': { surfaces: ['recess'], keepTri: onFloor },
  'bumper-face': { surfaces: ['trough'] },
  'side-bumper': { surfaces: ['trough'] },
  'side-route-box': {
    surfaces: ['housing', 'frame'],
    keepPoint: ([x]) => x > 8280,
    left: 'задняя линия короба на виде сбоку это стенка кузова, короб модели уходит под крышу',
  },
  'side-windscreen': {
    surfaces: ['seal'],
    keepTri: doorSide,
    keepPoint: ([x]) => x >= SIDE_VIEW_FRONT_MM,
    left:
      'задняя кромка стекла на виде сбоку чертежа отвечает стёклам под 9,5° в плане, на снимках ' +
      'они стоят под 5,5°: модель идёт по снимкам (вопрос front-windscreen-vee)',
  },
};

/** The pairs of the stage; `build` gives a part of the model by its identifier. */
export function frontOutlineChecks(
  build: (id: string) => BuiltPart,
  quality: QualityLevel,
): FrontOutlineCheck[] {
  const built = new Map<string, Tri[]>();
  const trisOf = (id: string): Tri[] => {
    const known = built.get(id);
    if (known !== undefined) return known;
    const made = partTriangles(build(id));
    built.set(id, made);
    return made;
  };
  return frontOutlines.map((outline) => {
    const rule = RULES[outline.id];
    const all = trisOf(outline.part).filter((tri) => rule.surfaces.includes(tri.surface));
    const tris =
      outline.id === 'windscreen-glass'
        ? sightTriangles(new FrontLayout(quality), 1).map((points) => ({
            points,
            surface: 'sight',
          }))
        : all.filter((tri) => rule.keepTri?.(tri, all) ?? true);
    const compared = rule.keepPoint ?? ((): boolean => true);
    const points = outline.points.filter(compared);
    return {
      outline,
      tris,
      points,
      compared,
      ...(rule.left === undefined ? {} : { left: rule.left }),
    };
  });
}

/** How far the compared points of a drawn outline stand from the outline of the model. */
export function frontOutlineDeviation(check: FrontOutlineCheck): Deviation {
  return pointsToOutline(check.tris, check.outline.view, check.points);
}
