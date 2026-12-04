import { BoxGeometry, Color, Matrix4, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { PartBatch } from './batch';

function makeBatch(): PartBatch {
  const parts = [1, 2, 3].map((size) => ({
    geometry: new BoxGeometry(size, size, size),
    matrix: new Matrix4().makeTranslation(size * 2, 0, 0),
  }));
  return new PartBatch(100, parts, new MeshBasicMaterial());
}

describe('PartBatch', () => {
  it('maps part ids to instances and back', () => {
    const batch = makeBatch();
    expect(batch.instanceOf(101)).toBe(1);
    expect(batch.instanceOf(99)).toBeUndefined();
    expect(batch.instanceOf(103)).toBeUndefined();
    expect(batch.idOf(2)).toBe(102);
    expect(batch.mesh.userData.pickBase).toBe(100);
  });

  it('keeps visibility per part', () => {
    const batch = makeBatch();
    batch.setVisible(101, false);
    expect(batch.isVisible(100)).toBe(true);
    expect(batch.isVisible(101)).toBe(false);
    expect(batch.isVisible(102)).toBe(true);
    batch.setVisible(101, true);
    expect(batch.isVisible(101)).toBe(true);
  });

  it('keeps the highlight colour per part', () => {
    const batch = makeBatch();
    batch.setHighlight(102, new Color(1, 0.5, 0.25));
    const target = new Color();
    expect(batch.getHighlight(102, target).g).toBeCloseTo(0.5);
    expect(batch.getHighlight(100, target).r).toBeCloseTo(1);
    expect(batch.getHighlight(100, target).g).toBeCloseTo(1);
    batch.setHighlight(102, null);
    expect(batch.getHighlight(102, target).g).toBeCloseTo(1);
  });

  it('keeps the placement per part and refuses foreign ids', () => {
    const batch = makeBatch();
    const placed = new Matrix4();
    batch.mesh.getMatrixAt(2, placed);
    expect(placed.elements[12]).toBe(6);
    expect(() => {
      batch.setVisible(7, false);
    }).toThrow(RangeError);
    expect(() => {
      batch.setHighlight(7, null);
    }).toThrow(RangeError);
  });
});
