// The static server of the end-to-end and smoke tests: paths stay inside their build, a malformed
// address is a 404 and not a crash, and / answers before any build exists.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createStaticServer, resolveFile } from './serve.mjs';

let dir: string;
let mounts: Record<string, string>;
let server: Server;
let base: string;
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ziu-serve-'));
  mkdirSync(join(dir, 'dist'));
  writeFileSync(join(dir, 'dist', 'index.html'), '<p>site</p>');
  writeFileSync(join(dir, 'secret.txt'), 'outside');
  symlinkSync(join(dir, 'secret.txt'), join(dir, 'dist', 'link.txt'));
  mounts = { '/ziu-682b/': join(dir, 'dist'), '/test/': join(dir, 'dist-test') };
  server = createStaticServer(mounts);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});
afterAll(async () => {
  await new Promise<void>((resolve) =>
    server.close(() => {
      resolve();
    }),
  );
  rmSync(dir, { recursive: true, force: true });
});

describe('serve', () => {
  it('serves a build file and nothing outside the build', () => {
    expect(resolveFile('/ziu-682b/', mounts)).toBe(join(dir, 'dist', 'index.html'));
    expect(resolveFile('/ziu-682b/../secret.txt', mounts)).toBeNull();
    expect(resolveFile('/ziu-682b/..%2fsecret.txt', mounts)).toBeNull();
    expect(resolveFile('/ziu-682b/%00', mounts)).toBeNull();
    expect(resolveFile('/other/index.html', mounts)).toBeNull();
    expect(resolveFile('/ziu-682b/link.txt', mounts)).toBeNull();
  });

  it('answers a malformed address with 404 and keeps running', async () => {
    expect((await fetch(`${base}/ziu-682b/%E0%A4%A`)).status).toBe(404);
    const page = await fetch(`${base}/ziu-682b/`);
    expect(page.status).toBe(200);
    expect(await page.text()).toBe('<p>site</p>');
  });

  it('answers the readiness probe without any build', async () => {
    const ready = await fetch(`${base}/`);
    expect(ready.status).toBe(200);
    expect((await fetch(`${base}/test/`)).status).toBe(404);
  });
});
