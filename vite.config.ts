import { execFileSync } from 'node:child_process';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { CONTENT_SECURITY_POLICY } from './tools/csp.mjs';

/** Build version: commit date and short hash (plan, section 11.4); two builds of one commit match. */
function gitVersion(): string {
  try {
    const run = (...args: string[]): string =>
      execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const stamp = run('log', '-1', '--format=%cs-%h');
    const dirty = run('status', '--porcelain', '--untracked-files=no') === '' ? '' : '-dirty';
    return stamp + dirty;
  } catch {
    return 'unknown';
  }
}

/** The content security policy as a meta tag, in builds only: the dev server needs inline code. */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'ziu-content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
        injectTo: 'head-prepend',
      },
    ],
  };
}

/**
 * Service pages (plan, section 7.6): the parts stand and the render probe. They exist on the dev
 * server and in the test build only; the usual build carries index.html alone (tools/dist-check.mjs).
 */
const SERVICE_PAGES: readonly string[] = ['probe.html', 'stand.html'];

// The usual build goes to dist/, the test build (vite build --mode test) to dist-test/.
export default defineConfig(({ command, mode }) => ({
  base: './',
  plugins: [react(), contentSecurityPolicy()],
  define: {
    __BUILD_VERSION__: JSON.stringify(command === 'serve' ? 'dev' : gitVersion()),
  },
  build: {
    outDir: mode === 'test' ? 'dist-test' : 'dist',
    emptyOutDir: true,
    sourcemap: false,
    assetsInlineLimit: 0,
    // the real budget is checked by smoke:dist (1.5 MB of compressed code); three alone is 0.7 MB raw
    chunkSizeWarningLimit: 1500,
    modulePreload: { polyfill: false },
    rolldownOptions: { input: mode === 'test' ? ['index.html', ...SERVICE_PAGES] : ['index.html'] },
  },
}));
