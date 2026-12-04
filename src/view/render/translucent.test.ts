import { DoubleSide, LessEqualDepth, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { setLayerAlpha, sortFarToNear, styleTranslucent } from './translucent';
import type { TranslucentLayer } from './translucent';

function layer(name: string, z: number, rank = 0): TranslucentLayer {
  return { name, index: 0, alpha: 0.5, rank, center: new Vector3(0, 0, z), materials: [] };
}

describe('translucent layers', () => {
  it('styles a material for the colour pass', () => {
    const material = new MeshBasicMaterial();
    styleTranslucent(material, 0.3);
    expect(material.transparent).toBe(true);
    expect(material.opacity).toBe(0.3);
    expect(material.depthWrite).toBe(false);
    expect(material.depthFunc).toBe(LessEqualDepth);
    expect(material.side).toBe(DoubleSide);
  });

  it('sets the transparency of the whole layer', () => {
    const a = new MeshBasicMaterial();
    const b = new MeshBasicMaterial();
    const target = { ...layer('skin', 0), materials: [a, b] };
    setLayerAlpha(target, 0.25);
    expect([a.opacity, b.opacity, target.alpha]).toEqual([0.25, 0.25, 0.25]);
  });

  it('orders the layers from far to near, nested shells by rank', () => {
    const camera = new PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(0, 0, 10);
    camera.lookAt(0, 0, 0);
    const near = layer('near', 4);
    const far = layer('far', -4);
    const outer = layer('outer', 0, 1);
    const inner = layer('inner', 0, 0);
    expect(sortFarToNear([near, outer, far, inner], camera).map((item) => item.name)).toEqual([
      'far',
      'inner',
      'outer',
      'near',
    ]);
  });
});
