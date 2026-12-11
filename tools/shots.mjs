// npm run shots: screenshots of the parts stand and the comparison sheets (plan, section 7.6). This
// is the host step: Node built-ins only. It reads the samples the sandbox hides (the drawing and the
// photographs), copies them for the run into shots/compare/.samples/, and runs the browser step,
// tools/capture-shots.mjs, through tools/sandbox.sh.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot, tryGit, useHostPath } from './lib/git.mjs';
import { CheckError, runTool } from './lib/report.mjs';

/** The drawing [Ч] and the owner's photographs, relative to the samples root. */
export const DRAWING = 'research/raw/eltroll2/img/ZIU9_A_10.jpg';
export const PHOTO_DIR = 'ref-photo';
/** Where the samples of one run lie; shots/ is in .gitignore and in the forbidden list. */
export const SAMPLES_DIR = 'shots/compare/.samples';
/** The data files that name the photographs of every sheet. */
const SAMPLES_DATA = ['src/data/body/formSamples.ts', 'src/data/body/frontSamples.ts'];
/** The stages that have comparison sheets, and the first sheet of each. */
export const STAGES = { form: 'side-right', front: 'front-end-view' };

/**
 * @typedef {{ compare: boolean, keep: boolean, part: string | null, stage: string | null }} ShotsArgs
 */

/**
 * @param {string} code
 * @param {string} place
 * @param {string} problem
 * @param {string} fix
 * @param {string} [repeat]
 */
function refuse(code, place, problem, fix, repeat = 'npm run shots') {
  return new CheckError({ code, place, problem, fix, repeat });
}

/**
 * The flags of the command and its refusals: --compare goes neither with --keep nor under CI.
 * @param {readonly string[]} argv
 * @param {Readonly<Record<string, string | undefined>>} env
 * @returns {ShotsArgs}
 */
export function parseArgs(argv, env) {
  /** @type {ShotsArgs} */
  const args = { compare: false, keep: false, part: null, stage: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--compare') args.compare = true;
    else if (arg === '--keep') args.keep = true;
    else if (arg === '--part' && /^[\w.-]+$/u.test(argv[i + 1] ?? '')) {
      args.part = argv[i + 1] ?? null;
      i += 1;
    } else if (arg === '--stage' && Object.hasOwn(STAGES, argv[i + 1] ?? '')) {
      args.stage = argv[i + 1] ?? null;
      i += 1;
    } else {
      throw refuse(
        'SHOTS003',
        String(arg),
        'неизвестный или неполный флаг.',
        `флаги: --part <id>, --stage <${Object.keys(STAGES).join('|')}>, --keep, --compare.`,
      );
    }
  }
  if (args.part !== null && args.stage !== null) {
    throw refuse(
      'SHOTS003',
      '--part --stage',
      'узел и стадия вместе не снимаются.',
      'оставьте один флаг.',
    );
  }
  if (!args.compare && args.stage === 'form') {
    throw refuse(
      'SHOTS003',
      '--stage form',
      'у стадии формы один узел.',
      'снимите его: --part body.shell; листы стадии: --compare --stage form.',
    );
  }
  if (args.compare && args.keep) {
    throw refuse(
      'SHOTS001',
      '--compare --keep',
      'листы сравнения несут чужие пиксели и в docs/ не сохраняются.',
      'запустите листы без --keep: они лягут в shots/compare/.',
      'npm run shots -- --compare',
    );
  }
  if (args.compare && args.part !== null) {
    throw refuse(
      'SHOTS003',
      '--compare --part',
      'листы сравнения снимают всю оболочку.',
      'уберите --part.',
    );
  }
  if (args.compare && (env.CI ?? '') !== '') {
    throw refuse(
      'SHOTS002',
      `CI=${env.CI ?? ''}`,
      'листы сравнения не собираются в CI: образцы лежат только на машине владельца.',
      'запустите команду на своей машине без переменной CI.',
      'npm run shots -- --compare',
    );
  }
  return args;
}

/**
 * The photographs the sheets name, read from the data file as text: the host step does not run
 * the code of src/. The unit test holds this list equal to the data.
 * @param {string} root
 * @returns {string[]}
 */
export function samplePhotos(root) {
  const text = SAMPLES_DATA.map((file) => readFileSync(join(root, file), 'utf8')).join('\n');
  const names = Array.from(text.matchAll(/\bfile: '([\w.-]+)'/gu), (match) => match[1] ?? '');
  return [...new Set(names)].filter((name) => name !== '');
}

/** @param {string} path */
function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/**
 * Copies the drawing and the photographs from the samples root into SAMPLES_DIR of the repository;
 * a missing one is listed, not an error.
 * @param {string} root the repository
 * @param {string} samplesRoot where research/raw/ and ref-photo/ are
 * @returns {{ dir: string, copied: string[], missing: string[] }}
 */
export function collectSamples(root, samplesRoot) {
  const dir = join(root, SAMPLES_DIR);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const wanted = [
    join(samplesRoot, DRAWING),
    ...samplePhotos(root).map((name) => join(samplesRoot, PHOTO_DIR, name)),
  ];
  /** @type {string[]} */
  const copied = [];
  /** @type {string[]} */
  const missing = [];
  for (const source of wanted) {
    const name = basename(source);
    if (isFile(source)) {
      copyFileSync(source, join(dir, name));
      copied.push(name);
    } else {
      missing.push(name);
    }
  }
  return { dir, copied, missing };
}

/**
 * The directory of the sheets of a stage: shots/compare/<stage>-<short hash>; a tree with changes
 * gets -dirty and may be rebuilt, the sheets of a clean commit are not overwritten (plan,
 * section 7.6).
 * @param {string} root
 * @param {keyof typeof STAGES} stage
 * @returns {{ commit: string, out: string }}
 */
function sheetsDir(root, stage) {
  const hash = tryGit(['rev-parse', '--short', 'HEAD'], root)?.trim() ?? '';
  if (hash === '') {
    throw refuse(
      'SHOTS006',
      'git rev-parse',
      'хэш коммита не прочитан.',
      'проверьте git.',
      'npm run shots -- --compare',
    );
  }
  const dirty = (tryGit(['status', '--porcelain', '--untracked-files=no'], root) ?? '') !== '';
  const commit = dirty ? `${hash}-dirty` : hash;
  const out = `shots/compare/${stage}-${commit}`;
  if (!dirty && isFile(join(root, out, `${STAGES[stage]}.png`))) {
    throw refuse(
      'SHOTS004',
      out,
      'листы этого коммита уже собраны и не перезаписываются.',
      'удалите каталог, если листы нужно собрать заново; листы одной стадии: --compare --stage <имя>.',
      'npm run shots -- --compare',
    );
  }
  return { commit, out };
}

/**
 * @param {string} root
 * @param {string[]} capture arguments of tools/capture-shots.mjs
 */
function runCapture(root, capture) {
  const inSandbox = (process.env.ZIU_SANDBOX ?? '') !== '';
  const [program, args] = inSandbox
    ? [process.execPath, ['tools/capture-shots.mjs', ...capture]]
    : [join(root, 'tools', 'sandbox.sh'), ['node', 'tools/capture-shots.mjs', ...capture]];
  const result = spawnSync(program, args, { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] });
  if (result.status !== 0) {
    throw refuse(
      'SHOTS007',
      'tools/capture-shots.mjs',
      `съёмка не прошла (${result.signal ?? `код ${String(result.status)}`}, вывод выше).`,
      'исправьте причину из вывода выше.',
    );
  }
}

/**
 * @param {string} root
 * @param {string | null} only the one stage to build, or null for every stage
 */
function compare(root, only) {
  if ((process.env.ZIU_SANDBOX ?? '') !== '') {
    throw refuse(
      'SHOTS005',
      'tools/sandbox.sh',
      'листы сравнения собираются снаружи песочницы: в ней образцы скрыты.',
      'запустите npm run shots -- --compare без tools/sandbox.sh, съёмку команда сама пустит в песочницу.',
      'npm run shots -- --compare',
    );
  }
  const stages = /** @type {(keyof typeof STAGES)[]} */ (
    Object.keys(STAGES).filter((stage) => only === null || stage === only)
  );
  const dirs = stages.map((stage) => ({ stage, ...sheetsDir(root, stage) }));
  const samplesRoot = process.env.ZIU_SAMPLES_ROOT ?? root;
  const samples = collectSamples(root, samplesRoot);
  try {
    for (const { stage, commit, out } of dirs) {
      const where = ['--commit', commit, '--out', out, '--samples', SAMPLES_DIR];
      runCapture(root, ['--compare', '--stage', stage, ...where]);
      process.stdout.write(`shots: листы в ${out}/\n`);
    }
  } finally {
    rmSync(samples.dir, { recursive: true, force: true });
  }
  for (const name of samples.missing) process.stdout.write(`shots: образец не найден: ${name}\n`);
}

function main() {
  useHostPath();
  const args = parseArgs(process.argv.slice(2), process.env);
  const root = repoRoot();
  if (args.compare) {
    compare(root, args.stage);
    return [];
  }
  const out = args.keep ? 'docs/acceptance' : 'shots';
  const which =
    args.stage !== null ? ['--stage', args.stage] : args.part !== null ? ['--part', args.part] : [];
  runCapture(root, ['--out', out, ...which]);
  process.stdout.write(`shots: снимки в ${out}/\n`);
  return [];
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runTool('tools/shots.mjs', main);
}
