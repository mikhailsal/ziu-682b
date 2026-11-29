import { execFileSync } from 'node:child_process';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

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

export default defineConfig(({ command }) => ({
  plugins: [react()],
  define: {
    __BUILD_VERSION__: JSON.stringify(command === 'serve' ? 'dev' : gitVersion()),
  },
  build: { outDir: 'dist', emptyOutDir: true },
}));
