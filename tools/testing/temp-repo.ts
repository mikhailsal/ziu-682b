// Throwaway git repositories for the self-check of the checks (plan, section 12.6): samples with
// violations are made here, never in the repository itself.
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const PROJECT = join(import.meta.dirname, '..', '..');
export const NOREPLY_EMAIL = '1+tester@users.noreply.github.com';

/** Configuration files a sample needs for the linters and formatters to run as in the project. */
const CONFIG_FILES = [
  '.gitignore',
  '.npmrc',
  '.prettierrc.json',
  '.prettierignore',
  '.stylelintrc.json',
  '.htmlvalidate.json',
  '.markdownlint-cli2.jsonc',
  'eslint.config.mjs',
  'package.json',
  'tsconfig.base.json',
  'tsconfig.json',
  'src/tsconfig.json',
];

export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
  output: string;
}

export class TempRepo {
  readonly dir: string;

  constructor(options: { configs?: boolean } = {}) {
    this.dir = mkdtempSync(join(tmpdir(), 'ziu-check-'));
    this.git('init', '-q', '-b', 'work');
    this.git('config', 'user.email', NOREPLY_EMAIL);
    this.git('config', 'user.name', 'Tester');
    this.git('config', 'commit.gpgsign', 'false');
    if (options.configs === true) {
      for (const file of CONFIG_FILES) {
        mkdirSync(dirname(join(this.dir, file)), { recursive: true });
        copyFileSync(join(PROJECT, file), join(this.dir, file));
      }
      symlinkSync(join(PROJECT, 'node_modules'), join(this.dir, 'node_modules'));
    }
  }

  git(...args: string[]): string {
    return execFileSync('git', args, { cwd: this.dir, encoding: 'utf8', stdio: 'pipe' });
  }

  write(path: string, content: string | Buffer): this {
    mkdirSync(dirname(join(this.dir, path)), { recursive: true });
    writeFileSync(join(this.dir, path), content);
    return this;
  }

  remove(path: string): this {
    rmSync(join(this.dir, path), { force: true, recursive: true });
    return this;
  }

  /** Stages everything (forced paths too) and commits; returns the new commit. */
  commit(message: string, env: NodeJS.ProcessEnv = {}, force: string[] = []): string {
    this.git('add', '-A');
    if (force.length > 0) this.git('add', '-f', ...force);
    execFileSync('git', ['commit', '-q', '--allow-empty', '-m', message], {
      cwd: this.dir,
      env: { ...process.env, ...env },
      stdio: 'pipe',
    });
    return this.git('rev-parse', 'HEAD').trim();
  }

  /** Runs a project tool (path relative to the project) or a command in this repository. */
  run(command: string[], env: NodeJS.ProcessEnv = {}): RunResult {
    const [program = '', ...args] = command;
    const isTool = program.startsWith('tools/');
    const base: NodeJS.ProcessEnv = { ...process.env };
    delete base.CHECK_BASE;
    const result = spawnSync(
      isTool ? process.execPath : program,
      isTool ? [join(PROJECT, program), ...args] : args,
      { cwd: this.dir, encoding: 'utf8', env: { ...base, ...env } },
    );
    return {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
      output: result.stdout + result.stderr,
    };
  }

  cleanup(): void {
    rmSync(this.dir, { recursive: true, force: true });
  }
}

/** @returns text of the given number of lines */
export function linesOf(count: number, line = 'const a = 1;'): string {
  return Array.from({ length: count }, () => line).join('\n') + '\n';
}
