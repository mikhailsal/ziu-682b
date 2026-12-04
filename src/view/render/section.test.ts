import {
  BackSide,
  DecrementWrapStencilOp,
  FrontSide,
  IncrementWrapStencilOp,
  NotEqualStencilFunc,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { SectionCut } from './section';

describe('SectionCut', () => {
  it('counts by increment and decrement, not by parity', () => {
    const cut = new SectionCut(0xff00ff);
    expect(cut.backFaces.side).toBe(BackSide);
    expect(cut.backFaces.stencilZPass).toBe(IncrementWrapStencilOp);
    expect(cut.backFaces.stencilFail).toBe(IncrementWrapStencilOp);
    expect(cut.frontFaces.side).toBe(FrontSide);
    expect(cut.frontFaces.stencilZPass).toBe(DecrementWrapStencilOp);
    expect(cut.backFaces.colorWrite).toBe(false);
    expect(cut.backFaces.depthTest).toBe(false);
  });

  it('draws the cap only where the stencil is not zero', () => {
    const cut = new SectionCut(0xff00ff);
    expect(cut.capMaterial.stencilFunc).toBe(NotEqualStencilFunc);
    expect(cut.capMaterial.stencilRef).toBe(0);
    expect(cut.capMaterial.stencilWrite).toBe(true);
  });

  it('keeps the cap quad on the plane', () => {
    const cut = new SectionCut(0xff00ff);
    cut.setPlane(new Vector3(0, 2, 0), -3);
    expect(cut.plane.normal.y).toBeCloseTo(1);
    expect(cut.plane.constant).toBeCloseTo(-1.5);
    expect(cut.plane.distanceToPoint(new Vector3(0, 1.5, 0))).toBeCloseTo(0);
  });
});
