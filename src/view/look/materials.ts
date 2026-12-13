// The materials of the model as the view shades them (plan, section 7.4). The model names a
// material, the view owns its look: `form` is the matte neutral look of the form stage, where a
// bend must read by its shading alone; `final` is the look of the finished model, with paint,
// glass and metal answering the environment.
import {
  BackSide,
  Color,
  DoubleSide,
  FrontSide,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type BufferGeometry,
  Float32BufferAttribute,
  type Material,
  type Plane,
} from 'three';
import type { MaterialId } from '../../model/index';

export const LOOKS = ['form', 'final'] as const;
export type Look = (typeof LOOKS)[number];

/** Colour, roughness and metalness of the matte look. */
const MATTE: Readonly<Record<MaterialId, readonly [number, number, number]>> = {
  reference: [0xc9ccd0, 0.82, 0],
  paint: [0xd8c79a, 0.55, 0],
  'paint-dark': [0x8c2a24, 0.55, 0],
  steel: [0x9aa2aa, 0.45, 0.6],
  aluminium: [0xc0c6cc, 0.4, 0.7],
  reflector: [0xbabec2, 0.3, 0.75],
  chrome: [0xd5d9dd, 0.3, 0.8],
  mirror: [0xb8c0c8, 0.2, 0.9],
  rubber: [0x202224, 0.9, 0],
  glass: [0x4a5660, 0.1, 0],
  plywood: [0xa07850, 0.8, 0],
  plastic: [0x7a7f85, 0.7, 0],
  fabric: [0x5a4a40, 0.95, 0],
  lamp: [0xf2eee0, 0.3, 0],
  'lamp-glass': [0xdadddc, 0.22, 0],
  'signal-glass': [0xdad9d3, 0.26, 0],
  'opal-glass': [0xdad9d3, 0.29, 0],
  'lamp-amber': [0xa35022, 0.32, 0],
};

interface Finish {
  readonly color: number;
  readonly roughness: number;
  readonly metalness: number;
  /** A lacquer layer over the colour: enamel paint, the lens of a lamp. */
  readonly clearcoat?: number;
  /** Below 1 the material is drawn after the opaque ones and blended over them. */
  readonly opacity?: number;
  /** How strongly the environment shows in the surface. */
  readonly reflection?: number;
}

/**
 * The finished look. Paint: the cream and the red of the Moscow livery of 1975–1986 (photograph
 * 1408715); the factory colours are an open question (`front-paint-scheme`), and a colour read
 * from a film frame is no measurement.
 */
const FINISHES: Readonly<Record<MaterialId, Finish>> = {
  reference: { color: 0xbfc3c7, roughness: 0.7, metalness: 0 },
  paint: { color: 0xe4dabc, roughness: 0.35, metalness: 0, clearcoat: 0.35 },
  'paint-dark': { color: 0xae3e25, roughness: 0.33, metalness: 0, clearcoat: 0.35 },
  steel: { color: 0x8d949b, roughness: 0.5, metalness: 0.85 },
  aluminium: { color: 0xc4c9ce, roughness: 0.32, metalness: 0.95 },
  reflector: { color: 0xe8e4dc, roughness: 0.27, metalness: 0.66, reflection: 1.15 },
  chrome: { color: 0xe8ebee, roughness: 0.1, metalness: 1, reflection: 1.3 },
  mirror: { color: 0xf2f4f6, roughness: 0.02, metalness: 1, reflection: 1.4 },
  rubber: { color: 0x141516, roughness: 0.85, metalness: 0 },
  glass: {
    color: 0x27333a,
    roughness: 0.016,
    metalness: 0,
    clearcoat: 1,
    opacity: 0.32,
    reflection: 6,
  },
  plywood: { color: 0xa07850, roughness: 0.8, metalness: 0 },
  plastic: { color: 0xeeeae0, roughness: 0.6, metalness: 0 },
  fabric: { color: 0x5a4a40, roughness: 0.95, metalness: 0 },
  'lamp-glass': { color: 0xe7e6dc, roughness: 0.16, metalness: 0, clearcoat: 0.7, opacity: 0.37 },
  // Estimate for the lower cover. Scatter most of the light and let the bulb show faintly.
  'signal-glass': {
    color: 0xb9b6aa,
    roughness: 0.26,
    metalness: 0,
    clearcoat: 0.65,
    opacity: 0.89,
  },
  // White diffusing glass on the front roof markers ([К], fig. 139a).
  'opal-glass': { color: 0xbdbcb5, roughness: 0.35, metalness: 0, clearcoat: 0.55 },
  'lamp-amber': { color: 0xa04b1c, roughness: 0.23, metalness: 0, clearcoat: 0.8 },
  lamp: { color: 0xb3aba0, roughness: 0.28, metalness: 0.35, clearcoat: 1, reflection: 1.4 },
};

export interface MaterialOptions {
  readonly clippingPlanes?: readonly Plane[];
  /** Draw both faces: a part cut open, or a shell seen from inside through a window. */
  readonly doubleSide?: boolean;
}

/** Whether a material is blended over the opaque picture in a look. */
export function isTranslucent(id: MaterialId, look: Look): boolean {
  return look === 'final' && (FINISHES[id].opacity ?? 1) < 1;
}

/** The thick diffusing cover still casts a distinct shadow on 511640 and 1236372. */
export function castsShadow(id: MaterialId, look: Look): boolean {
  return look === 'final' && (id === 'signal-glass' || !isTranslucent(id, look));
}

function matte(id: MaterialId, options: MaterialOptions): Material {
  const [color, roughness, metalness] = MATTE[id];
  return new MeshStandardMaterial({
    color: new Color(color),
    roughness,
    metalness,
    side: options.doubleSide === true ? DoubleSide : FrontSide,
    clippingPlanes: [...(options.clippingPlanes ?? [])],
  });
}

/** A new material for a named material of the model; the caller disposes of it. */
export function makeMaterial(id: MaterialId, look: Look, options: MaterialOptions = {}): Material {
  if (look === 'form') return matte(id, options);
  const finish = FINISHES[id];
  const translucent = isTranslucent(id, look);
  return new MeshPhysicalMaterial({
    color: new Color(finish.color),
    roughness: finish.roughness,
    metalness: finish.metalness,
    clearcoat: finish.clearcoat ?? 0,
    clearcoatRoughness: id === 'glass' ? 0.016 : 0.12,
    envMapIntensity: finish.reflection ?? 1,
    transparent: translucent,
    opacity: finish.opacity ?? 1,
    depthWrite: !translucent,
    side: options.doubleSide === true ? DoubleSide : FrontSide,
    clippingPlanes: [...(options.clippingPlanes ?? [])],
    // what the plan view cuts away casts no shadow on the section
    clipShadows: true,
  });
}

/**
 * Until the cabin is fitted the shell is a daylight backdrop. Give the inside of the
 * side walls a diffuse band of light at window height. It is seen in perspective through
 * the glass and falls away at the roof and below the sill. The unlit underside stays dark.
 */
export function makeDarkInside(
  geometry: BufferGeometry,
  surface: string | undefined,
  clippingPlanes: readonly Plane[] = [],
): Material {
  const wall = surface === 'side-right' || surface === 'side-left';
  if (wall) {
    const vertices = geometry.getAttribute('position');
    const colours = new Float32Array(vertices.count * 3);
    const daylight = new Color(surface === 'side-right' ? 0x839096 : 0x687782);
    const shade = new Color(0x171a1e);
    for (let i = 0; i < vertices.count; i += 1) {
      const y = vertices.getY(i);
      const strength = Math.max(0, Math.min(1, (y - 1.38) / 0.52, (2.63 - y) / 0.23));
      shade
        .clone()
        .lerp(daylight, strength)
        .toArray(colours, 3 * i);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  }
  return new MeshBasicMaterial({
    color: new Color(wall ? 0xffffff : 0x171a1e),
    vertexColors: wall,
    side: BackSide,
    clippingPlanes: [...clippingPlanes],
  });
}
