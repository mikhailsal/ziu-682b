import { Box3, DirectionalLight, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SUN_DIRECTION } from './environment';
import { SHADOW_MAP_SIZE, makeSunRig } from './lights';

const BODY = new Box3(new Vector3(-3.5, 0, -1.25), new Vector3(8.4, 3.3, 1.25));
const LAMP = new Box3(new Vector3(7.95, 0.58, 0.42), new Vector3(8.5, 1.18, 1.12));
const LOW_SUN = new Vector3(0.47, 0.45, 0.76).normalize();

function corners(box: Box3): Vector3[] {
  return [box.min.x, box.max.x].flatMap((x) =>
    [box.min.y, box.max.y].flatMap((y) => [box.min.z, box.max.z].map((z) => new Vector3(x, y, z))),
  );
}

function sunOf(rig: ReturnType<typeof makeSunRig>): DirectionalLight {
  const sun = rig.objects.find((item) => item instanceof DirectionalLight);
  if (!(sun instanceof DirectionalLight)) throw new Error('the rig has no sun');
  return sun;
}

function state(sun: DirectionalLight) {
  const { left, right, top, bottom, near, far } = sun.shadow.camera;
  return {
    position: sun.position.toArray(),
    target: sun.target.position.toArray(),
    lens: [left, right, top, bottom, near, far],
    bias: [sun.shadow.bias, sun.shadow.normalBias],
    intensity: sun.intensity,
  };
}

describe('the sun of the finished look', () => {
  it('covers the whole model from the direction of the stand until it is turned', () => {
    const sun = sunOf(makeSunRig(BODY));
    const centre = BODY.getCenter(new Vector3());
    const reach = BODY.getSize(new Vector3()).length() / 2 + 0.5;
    const towards = sun.position.clone().sub(centre);
    expect(towards.length()).toBeCloseTo(reach * 3, 9);
    expect(towards.normalize().distanceTo(SUN_DIRECTION)).toBeLessThan(1e-9);
    expect(sun.target.position.distanceTo(centre)).toBe(0);
    expect(state(sun).lens).toEqual([-reach, reach, reach, -reach, 0.1, reach * 6]);
    expect(state(sun).bias).toEqual([-0.0004, 0.01]);
    expect(sun.intensity).toBe(2.4);
  });

  it('narrows the shadow map to a focus without losing what stands before it', () => {
    const rig = makeSunRig(BODY);
    const sun = sunOf(rig);
    rig.aim(LOW_SUN, LAMP, 2);
    const half = LAMP.getSize(new Vector3()).length() / 2;
    const lens = sun.shadow.camera;
    expect([lens.left, lens.right, lens.top, lens.bottom]).toEqual([-half, half, half, -half]);
    expect(sun.target.position.distanceTo(LAMP.getCenter(new Vector3()))).toBe(0);
    const towards = sun.position.clone().sub(sun.target.position).normalize();
    expect(towards.distanceTo(LOW_SUN)).toBeLessThan(1e-9);
    const depth = (point: Vector3) => sun.position.clone().sub(point).dot(LOW_SUN);
    // every part of the body may cast into the focus, and the whole focus receives
    for (const corner of corners(BODY)) expect(depth(corner)).toBeGreaterThan(lens.near);
    for (const corner of corners(LAMP)) expect(depth(corner)).toBeLessThanOrEqual(lens.far);
    const texel = (2 * half) / SHADOW_MAP_SIZE;
    expect(texel).toBeLessThan(0.001);
    expect(sun.shadow.normalBias).toBeCloseTo(3 * texel, 12);
    expect(sun.shadow.bias).toBeLessThan(0);
    expect(sun.shadow.bias).toBeGreaterThan(-0.0004);
    expect(sun.intensity).toBeCloseTo(4.8, 12);
  });

  it('returns to the light of the stand exactly', () => {
    const rig = makeSunRig(BODY);
    const before = state(sunOf(rig));
    rig.aim(LOW_SUN, LAMP, 2);
    expect(state(sunOf(rig))).not.toEqual(before);
    rig.aim(SUN_DIRECTION);
    expect(state(sunOf(rig))).toEqual(before);
  });
});
