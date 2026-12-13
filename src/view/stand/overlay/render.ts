// Render the current stage once per photograph. The second pass bends its image plane only.
// Texture coordinates never sample the photograph: it stays an independent, untouched layer.
import {
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  UnsignedByteType,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import type { NicheForm } from '../../../data/index';
import { SUN_DIRECTION } from '../../look/environment';
import { stageSubject } from '../stage';
import { buildStandScene, type StandScene, type StandSubject } from '../standScene';
import { makeStandRenderer } from '../viewer';
import { plateCamera, radial } from './camera';
import type { Plate } from './plates';
import { sunDirection, type SunAngles } from './sun';

// At k = -0.06 the margin covers even the most off-centre scan (tested on all four edges).
export const MARGIN = 1.22;
export const MAX_K = 0.06;

function warp(grid: PlaneGeometry, plate: Plate, k: number): void {
  const { width, height } = plate;
  const uv = grid.getAttribute('uv');
  const position = grid.getAttribute('position');
  for (let i = 0; i < uv.count; i += 1) {
    const x = width * (0.5 + MARGIN * (uv.getX(i) - 0.5));
    const y = height * (0.5 + MARGIN * (0.5 - uv.getY(i)));
    const pixel = radial(plate, x, y, k);
    position.setXYZ(i, (2 * pixel.x) / width - 1, 1 - (2 * pixel.y) / height, 0);
  }
  position.needsUpdate = true;
}

interface Visibility {
  readonly bumper: boolean;
  readonly markers: boolean;
  /** The sun of the frame; without it the model keeps the light of the stand. */
  readonly sun?: SunAngles | null;
  /** The reading of the headlamp recess; left out, the model as it stands. */
  readonly niche?: NicheForm;
}

function sameSun(a: SunAngles | null, b: SunAngles | null): boolean {
  return a?.azimuth === b?.azimuth && a?.elevation === b?.elevation;
}

/** The meshes a frame can hide: the bumper, the upper markers and the fittings of a bare front. */
function fittings(subject: StandSubject, stand: StandScene) {
  function meshesFor(id: string, include: (name: string) => boolean = () => true) {
    const part = subject.parts.find((item) => item.id === id);
    const pieces = part?.fixed.filter((piece) => include(piece.surface ?? ''));
    return stand.scene.children.filter(
      (item) => item instanceof Mesh && pieces?.some((piece) => piece.geometry === item.geometry),
    );
  }
  const upper = (surface: string) => surface.startsWith('marker-');
  return {
    bumperMeshes: meshesFor('body.bumper-front'),
    markerMeshes: meshesFor('body.marker-lamps', upper),
    // The bare front of № 117 still has the spindles below the moulding.
    stripped: [
      ...meshesFor('body.headlamps'),
      ...meshesFor('body.marker-lamps', (name) => !upper(name)),
      ...meshesFor('cab.wipers', (name) => name !== 'spindle' && name !== 'mounting-foot'),
    ],
  };
}

/** The photographs are fitted to the front end: this much of the body gets the shadow map, m. */
const FRONT_DEPTH = 0.9;

/** The sun of the frame with its hard shadows, or the light of the stand. */
function shine(stand: StandScene, sun: SunAngles | null): void {
  if (sun === null) {
    stand.sun(SUN_DIRECTION);
    return;
  }
  // A texel of about 2 mm on the front, where the recesses are 10–40 mm deep.
  const focus = stand.bounds.clone();
  focus.min.x = focus.max.x - FRONT_DEPTH;
  stand.sun(sunDirection(sun), { hard: true, focus });
}

/** The stage in one reading of the recess, without its ground, and the meshes a frame hides. */
function stageFor(niche: NicheForm, renderer: WebGLRenderer) {
  const subject = stageSubject('front', 'high', niche);
  const stand = buildStandScene(subject, { look: 'final', lines: false }, renderer);
  for (const item of stand.scene.children) {
    if (item instanceof Mesh && item.material instanceof ShadowMaterial) item.visible = false;
  }
  return { stand, ...fittings(subject, stand) };
}

export function modelLayer(canvas: HTMLCanvasElement) {
  const renderer = makeStandRenderer(canvas);
  // The other reading is built when it is first asked for.
  const stages = new Map<NicheForm, ReturnType<typeof stageFor>>();
  const stageOf = (niche: NicheForm) => {
    const made = stages.get(niche) ?? stageFor(niche, renderer);
    stages.set(niche, made);
    return made;
  };
  stageOf('funnel');
  const type = renderer.extensions.has('EXT_color_buffer_float') ? HalfFloatType : UnsignedByteType;
  const target = new WebGLRenderTarget(1, 1, { type, samples: 2 });
  const screen = new Scene();
  const lens = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  lens.position.z = 1;
  const grid = new PlaneGeometry(2, 2, 128, 128);
  const material = new MeshBasicMaterial({
    map: target.texture,
    transparent: true,
    blending: NoBlending,
  });
  const plane = new Mesh(grid, material);
  plane.frustumCulled = false;
  screen.add(plane);
  let previous: Plate | undefined;
  let visible: Visibility = { bumper: true, markers: true };
  let lit: SunAngles | null = null;
  let shown: NicheForm = 'funnel';
  return {
    render(plate: Plate, k: number, show: Visibility) {
      const sun = show.sun ?? null;
      const niche = show.niche ?? 'funnel';
      // Each reading has its own sun and shadow map: light it again when it comes back.
      const turned = !sameSun(lit, sun) || shown !== niche;
      const changed = visible.bumper !== show.bumper || visible.markers !== show.markers;
      if (previous !== plate || changed || turned) {
        const { stand, bumperMeshes, markerMeshes, stripped } = stageOf(niche);
        // The stand caches its first shadow map. Remove shadows with the fittings.
        if (changed || previous?.fittingsRemoved !== plate.fittingsRemoved) {
          renderer.shadowMap.needsUpdate = true;
        }
        if (turned) shine(stand, sun);
        lit = sun;
        shown = niche;
        visible = show;
        for (const mesh of stripped) mesh.visible = !plate.fittingsRemoved;
        for (const mesh of bumperMeshes) mesh.visible = show.bumper;
        for (const mesh of markerMeshes) mesh.visible = show.markers;
        const { width, height } = plate;
        const scale = Math.min(2.5, 2000 / Math.max(width, height));
        renderer.setSize(Math.round(width * scale), Math.round(height * scale), false);
        target.setSize(Math.round(width * scale * MARGIN), Math.round(height * scale * MARGIN));
        const camera = plateCamera(plate, MARGIN);
        renderer.setRenderTarget(target);
        stand.light(camera);
        renderer.render(stand.scene, camera);
        renderer.setRenderTarget(null);
        previous = plate;
      }
      warp(grid, plate, k);
      renderer.render(screen, lens);
    },
    dispose() {
      for (const { stand } of stages.values()) stand.dispose();
      material.dispose();
      grid.dispose();
      target.dispose();
      renderer.dispose();
    },
  };
}
