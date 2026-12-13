// The surroundings the finished model reflects, generated in the application (plan, section 7.4):
// an overcast sky that is brighter towards the sun, a dark ground and the sun itself. No image
// file is loaded; the picture is filtered once into an environment map.
import {
  BackSide,
  BufferAttribute,
  Color,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  Vector3,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';

/** From the model towards the sun: ahead of the vehicle, on its door side, 50° above the road. */
export const SUN_DIRECTION = new Vector3(0.55, 0.77, 0.33).normalize();

/**
 * The turn of the environment map about the vertical (the Y of a material's `envMapRotation`)
 * that brings the painted sun over the given direction. The renderer looks the map up along the
 * world direction turned back by this angle, and a turn about Y lowers the azimuth atan2(z, x).
 */
export function skyTurn(direction: Vector3): number {
  return Math.atan2(SUN_DIRECTION.z, SUN_DIRECTION.x) - Math.atan2(direction.z, direction.x);
}

const SKY = {
  zenith: new Color(0x7395bd),
  horizon: new Color(0xe1ebf1),
  ground: new Color(0x34373a),
  /** How much brighter the sky is around the sun than opposite it. */
  glow: 1.6,
} as const;

// A broken horizon gives curved glass a moving reflection. Broad sky openings between
// shaded walls supply the vertical highlights. No photograph is used as a texture.
function skyColour(direction: Vector3): Color {
  const { x, y, z } = direction;
  if (y < -0.095) return SKY.ground.clone().multiplyScalar(1.2 + y * 0.65);
  const azimuth = Math.atan2(z, x);
  const skyline = 0.09 + 0.056 * Math.sin(5 * azimuth) + 0.04 * Math.sin(17 * azimuth);
  const bay = Math.sin(azimuth * 12 + 1.8);
  if (y < skyline && bay < 0.67) {
    const window =
      y > -0.08 && y < skyline - 0.015 && Math.sin(52 * azimuth) > -0.3 && Math.cos(78 * y) > -0.5;
    return new Color(window ? 0xacc2d5 : 0x283138);
  }
  const colour = SKY.horizon.clone().lerp(SKY.zenith, Math.max(0, y) ** 0.65);
  const towardsSun = Math.max(0, direction.dot(SUN_DIRECTION));
  const light = y < skyline && bay > 0.67 ? 1.9 : 1;
  return colour.multiplyScalar(light + SKY.glow * towardsSun ** 6);
}

function skyDome(): Mesh {
  const geometry = new SphereGeometry(50, 256, 128);
  const position = geometry.getAttribute('position');
  const colours = new Float32Array(position.count * 3);
  const direction = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    direction.fromBufferAttribute(position, i).normalize();
    skyColour(direction).toArray(colours, i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: BackSide }));
}

function sunDisc(): Mesh {
  const disc = new Mesh(
    new SphereGeometry(2.2, 16, 8),
    new MeshBasicMaterial({ color: new Color(30, 29, 26) }),
  );
  disc.position.copy(SUN_DIRECTION).multiplyScalar(45);
  return disc;
}

/**
 * The filtered environment map as its render target: the caller sets `texture` on the scene and
 * disposes of the target, which frees the texture with its framebuffer.
 */
export function makeEnvironment(renderer: WebGLRenderer): WebGLRenderTarget {
  const scene = new Scene();
  const parts = [skyDome(), sunDisc()];
  scene.add(...parts);
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0.01);
  generator.dispose();
  for (const part of parts) {
    part.geometry.dispose();
    (part.material as MeshBasicMaterial).dispose();
  }
  return target;
}
