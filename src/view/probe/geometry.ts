// Shapes of the probe scene. Every shape has the same attributes (position, normal, uv) so that
// they can share one BatchedMesh; sheets and tubes are closed bodies with real thickness, which the
// section caps need (plan, section 7.4).
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  SphereGeometry,
} from 'three';

/** Keeps position, normal and uv only, so every geometry fits one batch. */
export function normalised(geometry: BufferGeometry): BufferGeometry {
  for (const name of Object.keys(geometry.attributes)) {
    if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
  }
  if (!geometry.hasAttribute('uv')) {
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2));
  }
  return geometry;
}

/** A box, 12 triangles; a sheet is a box with a small thickness. */
export function boxShape(width: number, height: number, depth: number): BufferGeometry {
  return normalised(new BoxGeometry(width, height, depth));
}

/** A closed cylinder along y; 4 * segments triangles. */
export function cylinderShape(radius: number, length: number, segments: number): BufferGeometry {
  return normalised(new CylinderGeometry(radius, radius, length, segments, 1, false));
}

/** A sphere; about 2 * segments * (segments - 1) triangles. */
export function sphereShape(radius: number, segments: number): BufferGeometry {
  return normalised(new SphereGeometry(radius, segments, Math.max(2, segments >> 1)));
}

/** Triangles of an indexed or plain geometry. */
export function triangleCount(geometry: BufferGeometry): number {
  return (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
}

/** Signed volume of a closed mesh by the divergence theorem; positive when it faces outward. */
export function signedVolume(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position');
  const index = geometry.index;
  const count = index?.count ?? position.count;
  const at = (i: number): [number, number, number] => {
    const v = index === null ? i : index.getX(i);
    return [position.getX(v), position.getY(v), position.getZ(v)];
  };
  let volume = 0;
  for (let i = 0; i < count; i += 3) {
    const [ax, ay, az] = at(i);
    const [bx, by, bz] = at(i + 1);
    const [cx, cy, cz] = at(i + 2);
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return volume;
}

type Vec = [number, number, number];

class MeshBuilder {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly indices: number[] = [];

  /** A quad p0 p1 p2 p3, counter-clockwise seen from the side the normal points to. */
  quad(p0: Vec, p1: Vec, p2: Vec, p3: Vec, normals: [Vec, Vec, Vec, Vec]): void {
    const first = this.positions.length / 3;
    [p0, p1, p2, p3].forEach((point, i) => {
      this.positions.push(...point);
      this.normals.push(...(normals[i] ?? [0, 1, 0]));
    });
    this.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute(
      'uv',
      new BufferAttribute(new Float32Array((this.positions.length / 3) * 2), 2),
    );
    geometry.setIndex(this.indices);
    return geometry;
  }
}

/**
 * A pipe of the frame as a closed body: outer wall, inner wall (facing the bore) and two end rings;
 * 8 * segments triangles. The axis is y, the centre is the origin.
 */
export function closedTube(
  outerRadius: number,
  innerRadius: number,
  length: number,
  segments: number,
): BufferGeometry {
  const builder = new MeshBuilder();
  const h = length / 2;
  const ring = (r: number, a: number, y: number): Vec => [r * Math.cos(a), y, r * Math.sin(a)];
  const radial = (a: number): Vec => [Math.cos(a), 0, Math.sin(a)];
  const inward = (a: number): Vec => [-Math.cos(a), 0, -Math.sin(a)];
  for (let i = 0; i < segments; i += 1) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const [r0, r1, n0, n1] = [radial(a0), radial(a1), inward(a0), inward(a1)];
    builder.quad(
      ring(outerRadius, a0, -h),
      ring(outerRadius, a0, h),
      ring(outerRadius, a1, h),
      ring(outerRadius, a1, -h),
      [r0, r0, r1, r1],
    );
    builder.quad(
      ring(innerRadius, a0, -h),
      ring(innerRadius, a1, -h),
      ring(innerRadius, a1, h),
      ring(innerRadius, a0, h),
      [n0, n0, n1, n1],
    );
    const up: Vec = [0, 1, 0];
    const down: Vec = [0, -1, 0];
    builder.quad(
      ring(outerRadius, a0, h),
      ring(innerRadius, a0, h),
      ring(innerRadius, a1, h),
      ring(outerRadius, a1, h),
      [up, up, up, up],
    );
    builder.quad(
      ring(outerRadius, a0, -h),
      ring(outerRadius, a1, -h),
      ring(innerRadius, a1, -h),
      ring(innerRadius, a0, -h),
      [down, down, down, down],
    );
  }
  return builder.build();
}
