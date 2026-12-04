import { BoxGeometry, Color, MeshBasicMaterial } from 'three';
import type { BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { MergedLayer } from './ranges';

function makeLayer(): MergedLayer {
  const parts = [10, 11, 12].map((id) => ({ id, geometry: new BoxGeometry(1, 1, 1) }));
  return new MergedLayer(parts, new MeshBasicMaterial());
}

describe('MergedLayer', () => {
  it('keeps a table of index ranges per part', () => {
    const layer = makeLayer();
    expect(layer.ranges.map((range) => range.indexStart)).toEqual([0, 36, 72]);
    expect(layer.ranges.every((range) => range.indexCount === 36)).toBe(true);
    expect(layer.drawnTriangles).toBe(36);
    expect(layer.partAtFace(0)).toBe(10);
    expect(layer.partAtFace(11)).toBe(10);
    expect(layer.partAtFace(12)).toBe(11);
    expect(layer.partAtFace(35)).toBe(12);
    expect(layer.partAtFace(36)).toBeUndefined();
  });

  it('leaves a hidden part out of the draw and finds the owner of later triangles', () => {
    const layer = makeLayer();
    layer.setVisible(11, false);
    layer.flush();
    expect(layer.isVisible(11)).toBe(false);
    expect(layer.drawnTriangles).toBe(24);
    expect(layer.partAtFace(11)).toBe(10);
    expect(layer.partAtFace(12)).toBe(12);
    expect(layer.mesh.geometry.drawRange.count).toBe(72);
    layer.setVisible(11, true);
    layer.flush();
    expect(layer.drawnTriangles).toBe(36);
    expect(layer.partAtFace(12)).toBe(11);
  });

  it('writes the highlight colour into the range of one part only', () => {
    const layer = makeLayer();
    layer.setHighlight(11, new Color(2, 0, 0));
    const color = layer.mesh.geometry.getAttribute('color') as BufferAttribute;
    const second = layer.ranges[1];
    expect(second).toBeDefined();
    expect(color.getX(second?.vertexStart ?? 0)).toBe(2);
    expect(color.getX(0)).toBe(1);
    layer.setHighlight(11, null);
    expect(color.getX(second?.vertexStart ?? 0)).toBe(1);
  });

  it('refuses unknown ids and geometries without an index', () => {
    const layer = makeLayer();
    expect(() => {
      layer.setVisible(99, false);
    }).toThrow(RangeError);
    const bare = new BoxGeometry(1, 1, 1);
    bare.setIndex(null);
    expect(() => new MergedLayer([{ id: 1, geometry: bare }], new MeshBasicMaterial())).toThrow(
      'indexed',
    );
  });
});
