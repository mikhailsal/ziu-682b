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
  chrome: [0xd5d9dd, 0.3, 0.8],
  mirror: [0xb8c0c8, 0.2, 0.9],
  rubber: [0x202224, 0.9, 0],
  glass: [0x4a5660, 0.1, 0],
  plywood: [0xa07850, 0.8, 0],
  plastic: [0x7a7f85, 0.7, 0],
  fabric: [0x5a4a40, 0.95, 0],
  lamp: [0xf2eee0, 0.3, 0],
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
  paint: { color: 0xe6dcc0, roughness: 0.42, metalness: 0, clearcoat: 0.35 },
  'paint-dark': { color: 0xa83224, roughness: 0.4, metalness: 0, clearcoat: 0.35 },
  steel: { color: 0x8d949b, roughness: 0.5, metalness: 0.85 },
  aluminium: { color: 0xc4c9ce, roughness: 0.32, metalness: 0.95 },
  chrome: { color: 0xe8ebee, roughness: 0.1, metalness: 1, reflection: 1.3 },
  mirror: { color: 0xf2f4f6, roughness: 0.02, metalness: 1, reflection: 1.4 },
  rubber: { color: 0x141516, roughness: 0.85, metalness: 0 },
  glass: {
    color: 0x9db3ad,
    roughness: 0.04,
    metalness: 0,
    clearcoat: 1,
    opacity: 0.34,
    reflection: 1.8,
  },
  plywood: { color: 0xa07850, roughness: 0.8, metalness: 0 },
  plastic: { color: 0xeeeae0, roughness: 0.6, metalness: 0 },
  fabric: { color: 0x5a4a40, roughness: 0.95, metalness: 0 },
  lamp: { color: 0xc4ccd0, roughness: 0.16, metalness: 0.6, clearcoat: 1, reflection: 1.4 },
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
    clearcoatRoughness: 0.12,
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
 * The inside of a shell that has no interior yet: what is seen through a window or a gap is a
 * dim grey, as a saloon in daylight is on a photograph taken from the street.
 */
export function makeDarkInside(clippingPlanes: readonly Plane[] = []): Material {
  return new MeshBasicMaterial({
    color: new Color(0x2e3438),
    side: BackSide,
    clippingPlanes: [...clippingPlanes],
  });
}
