import { BoxGeometry, DataTexture } from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildMemoryReport,
  geometryBytes,
  MOBILE_LIMIT_BYTES,
  shadowMapBytes,
  targetBytes,
  textureBytes,
} from './memory';

describe('memory estimate', () => {
  it('counts the attribute buffers and the index of a geometry', () => {
    const box = new BoxGeometry(1, 1, 1);
    // 24 vertices: position, normal (3 floats), uv (2 floats); 36 indices of 2 bytes
    expect(geometryBytes(box)).toBe(24 * (3 + 3 + 2) * 4 + 36 * 2);
  });

  it('counts a data texture and treats a missing one as zero', () => {
    const texture = new DataTexture(new Float32Array(16), 2, 2);
    expect(textureBytes(texture)).toBe(64);
    expect(textureBytes(null)).toBe(0);
  });

  it('counts a render target with and without multisampling', () => {
    const plain = { name: 'scene', width: 100, height: 50, colorBytes: 4, depthStencilBytes: 4 };
    expect(targetBytes(plain)).toBe(100 * 50 * 8);
    expect(targetBytes({ ...plain, samples: 4 })).toBe(100 * 50 * 8 * 4 + 100 * 50 * 4);
    expect(shadowMapBytes(1024)).toBe(4 * 1024 * 1024);
  });

  it('adds the parts and compares them with the limit', () => {
    const target = { name: 'id', width: 256, height: 144, colorBytes: 4, depthStencilBytes: 4 };
    const report = buildMemoryReport(
      { geometry: 1000, batchTextures: 100, bvh: 50, shadowMaps: 10, targets: [target] },
      MOBILE_LIMIT_BYTES,
    );
    expect(report.total).toBe(1160 + 256 * 144 * 8);
    expect(report.withinLimit).toBe(true);
    const over = buildMemoryReport(
      { geometry: MOBILE_LIMIT_BYTES + 1, batchTextures: 0, targets: [] },
      MOBILE_LIMIT_BYTES,
    );
    expect(over.withinLimit).toBe(false);
  });
});
