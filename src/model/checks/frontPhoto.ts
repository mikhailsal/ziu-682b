// Registration landmarks in model millimetres. Corners are the intersections of the straight
// edges extended through the fillets, so the observations don't depend on the corner radius.
import { frontEnd, shellForm } from '../../data/index';
import { GLASS_EDGE_MM } from '../body/front/headlamps';
import { FrontLayout } from '../body/front/layout';
import { recessFloorX } from '../body/front/mask';
import { markerFrame } from '../body/front/roofMarker';
import type { Vec3 } from '../core/meshBuilder';
import { add } from '../core/sweep';

const { windscreen, lamps, headlamp, emblem, route, bumper } = frontEnd;
const middle = ([low, high]: readonly [number, number]): number => (low + high) / 2;

/** l/r are image left (door side) and right. The centre post is on the symmetry plane. */
export function frontPhotoMarks() {
  const layout = new FrontLayout('high');
  const { surface } = layout;
  const [low, high] = windscreen.seal.y;
  const edge = surface.runAt(windscreen.seal.z[1]);
  const seal = (run: number, y: number): Vec3 => layout.point([run, y], windscreen.sealProudMm - 1);
  const lamp = (side: number): Vec3 => {
    const box = lamps.side;
    const [run, y] = surface.fromFrontView(side * middle(box.z), middle(box.y));
    return add(surface.wall(run, y), surface.normal(run, y), box.proudMm);
  };
  const lampX = recessFloorX(layout) + GLASS_EDGE_MM; // plane of the rim of the glass
  const [z, y] = headlamp.centre;
  const x = route.faceXMm;
  const { frame } = route;
  const face = shellForm.front.xMm + bumper.reachMm - bumper.faceSetbackMm;
  const end = bumper.endXMm;
  const half = bumper.halfWidthMm - bumper.faceSetbackMm;
  const { topMm: top, bottomMm: bottom } = bumper;
  return {
    tl: seal(edge, high),
    tc: seal(0, high),
    tr: seal(-edge, high),
    bl: seal(edge, low),
    bc: seal(0, low),
    br: seal(-edge, low),
    hl: [lampX, y, z],
    hr: [lampX, y, -z],
    a: [x, frame.y[1], frame.z[1]],
    b: [x, frame.y[1], frame.z[0]],
    c: [x, frame.y[0], frame.z[0]],
    d: [x, frame.y[0], frame.z[1]],
    e: add(surface.wall(0, emblem.centreY), [1, 0, 0], emblem.thickMm),
    // A mark covers the middle of the whole light including the sloped ends.
    // Use the bulb axis in fig. 139a. The lens tip is well past it in oblique views.
    ml: markerFrame(surface, 1).bulb,
    mr: markerFrame(surface, -1).bulb,
    sl: lamp(1),
    sr: lamp(-1),
    k: [face, top, 0],
    j: [face, bottom, 0],
    ul: [end, top, half],
    dl: [end, bottom, half],
    ur: [end, top, -half],
    dr: [end, bottom, -half],
  } satisfies Record<string, Vec3>;
}
