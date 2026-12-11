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

const SKY = {
  zenith: new Color(0x8ea3b8),
  horizon: new Color(0xe3e6e4),
  ground: new Color(0x34373a),
  /** How much brighter the sky is around the sun than opposite it. */
  glow: 1.6,
} as const;

function skyColour(direction: Vector3): Color {
  if (direction.y < 0) {
    return SKY.horizon.clone().lerp(SKY.ground, Math.min(1, -direction.y * 6));
  }
  const colour = SKY.horizon.clone().lerp(SKY.zenith, direction.y ** 0.6);
  const towardsSun = Math.max(0, direction.dot(SUN_DIRECTION));
  return colour.multiplyScalar(1 + SKY.glow * towardsSun ** 6);
}

function skyDome(): Mesh {
  const geometry = new SphereGeometry(50, 48, 24);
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
  const target = generator.fromScene(scene, 0.03);
  generator.dispose();
  for (const part of parts) {
    part.geometry.dispose();
    (part.material as MeshBasicMaterial).dispose();
  }
  return target;
}
