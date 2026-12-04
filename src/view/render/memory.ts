// Memory estimate of geometry, batch textures and render targets, in bytes (plan, section 7.5:
// at most 300 MB on the high level and 150 MB on the mobile one). Counts the buffers the way the
// GPU holds them; the driver adds padding and mip levels this estimate leaves out.
import type { BufferAttribute, BufferGeometry, InterleavedBufferAttribute, Texture } from 'three';

export const MOBILE_LIMIT_BYTES = 150 * 1024 * 1024;
export const HIGH_LIMIT_BYTES = 300 * 1024 * 1024;

type Attribute = BufferAttribute | InterleavedBufferAttribute;

function bufferOf(attribute: Attribute): { array: { byteLength: number } } {
  return 'isInterleavedBufferAttribute' in attribute ? attribute.data : attribute;
}

/** Bytes of the attribute buffers and the index of a geometry; an interleaved buffer counts once. */
export function geometryBytes(geometry: BufferGeometry): number {
  const seen = new Set<unknown>();
  let bytes = 0;
  const add = (attribute: Attribute): void => {
    const holder = bufferOf(attribute);
    if (seen.has(holder)) return;
    seen.add(holder);
    bytes += holder.array.byteLength;
  };
  for (const attribute of Object.values(geometry.attributes)) add(attribute);
  if (geometry.index !== null) add(geometry.index);
  return bytes;
}

/** Bytes of a data texture (batch matrices, colours, indirect table); 0 for a missing one. */
export function textureBytes(texture: Texture | null | undefined): number {
  const data = (texture?.image as { data?: { byteLength?: number } } | null | undefined)?.data;
  return data?.byteLength ?? 0;
}

export interface TargetSpec {
  name: string;
  width: number;
  height: number;
  /** Bytes per pixel of the colour attachment, 0 when there is none. */
  colorBytes: number;
  /** Bytes per pixel of depth plus stencil (24 + 8 bits is 4). */
  depthStencilBytes: number;
  /** Multisampling; 0 or 1 is off. A multisampled target keeps a resolve copy of the colour. */
  samples?: number;
}

/** Bytes of one render target. */
export function targetBytes(spec: TargetSpec): number {
  const samples = Math.max(1, spec.samples ?? 0);
  const pixels = spec.width * spec.height;
  const resolve = samples > 1 ? pixels * spec.colorBytes : 0;
  return pixels * (spec.colorBytes + spec.depthStencilBytes) * samples + resolve;
}

/** Bytes of one shadow map (a depth texture of 4 bytes per texel). */
export function shadowMapBytes(size: number): number {
  return size * size * 4;
}

export interface MemoryReport {
  geometry: number;
  batchTextures: number;
  bvh: number;
  targets: { name: string; bytes: number }[];
  shadowMaps: number;
  total: number;
  limit: number;
  withinLimit: boolean;
}

export interface MemoryParts {
  geometry: number;
  batchTextures: number;
  bvh?: number;
  targets: readonly TargetSpec[];
  shadowMaps?: number;
}

/** Sums the parts of the estimate and compares the total with a limit. */
export function buildMemoryReport(parts: MemoryParts, limit: number): MemoryReport {
  const targets = parts.targets.map((spec) => ({ name: spec.name, bytes: targetBytes(spec) }));
  const bvh = parts.bvh ?? 0;
  const shadowMaps = parts.shadowMaps ?? 0;
  const total =
    parts.geometry +
    parts.batchTextures +
    bvh +
    shadowMaps +
    targets.reduce((sum, target) => sum + target.bytes, 0);
  return {
    geometry: parts.geometry,
    batchTextures: parts.batchTextures,
    bvh,
    targets,
    shadowMaps,
    total,
    limit,
    withinLimit: total <= limit,
  };
}
