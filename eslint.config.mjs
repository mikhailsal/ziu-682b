// ESLint: strict type-checked rules for every TypeScript and JavaScript file (plan, section 11).
import { fileURLToPath } from 'node:url';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const gitignore = fileURLToPath(new URL('.gitignore', import.meta.url));
const prettierignore = fileURLToPath(new URL('.prettierignore', import.meta.url));

/**
 * Layers of src/ and the layers each may import (plan, section 5.2). Every layer has one entry,
 * index.ts; another layer's internal files are never imported.
 * @type {Record<string, { layers: string[], packages: string[] }>}
 */
const LAYERS = {
  data: { layers: [], packages: [] },
  sim: { layers: ['data'], packages: [] },
  session: { layers: ['sim', 'data'], packages: [] },
  model: { layers: ['data'], packages: ['three', 'three-mesh-bvh'] },
  view: { layers: ['session', 'sim', 'model', 'data'], packages: ['three', 'three-mesh-bvh'] },
  audio: { layers: ['session', 'data'], packages: [] },
  schematics: { layers: ['session', 'data'], packages: ['react'] },
  lessons: { layers: ['data'], packages: [] },
  scenarios: { layers: ['data'], packages: [] },
  ui: {
    layers: ['session', 'view', 'schematics', 'lessons', 'scenarios', 'data'],
    packages: ['react', 'react-dom', 'zustand'],
  },
  app: {
    layers: ['session', 'view', 'ui', 'schematics', 'lessons', 'scenarios', 'audio', 'data'],
    packages: ['react', 'react-dom', 'zustand'],
  },
};
const FRAMEWORK_PACKAGES = ['three', 'three-mesh-bvh', 'react', 'react-dom', 'zustand'];

/**
 * @param {string} layer
 * @returns {import('eslint').Linter.Config}
 */
function layerBoundaries(layer) {
  const own = LAYERS[layer];
  if (own === undefined) throw new Error(`unknown layer ${layer}`);
  const others = Object.keys(LAYERS).filter((name) => name !== layer);
  const patterns = others.map((name) => ({
    group: own.layers.includes(name)
      ? [`**/${name}/**`, `!**/${name}/index`, `!**/${name}/index.ts`]
      : [`**/${name}`, `**/${name}/**`],
    message: own.layers.includes(name)
      ? `Импорт слоя ${name} только через его index.ts (план, раздел 5.2).`
      : `Слой ${layer} не импортирует слой ${name} (план, раздел 5.2).`,
  }));
  const barred = FRAMEWORK_PACKAGES.filter((name) => !own.packages.includes(name));
  const message = (/** @type {string} */ name) =>
    `Слой ${layer} не импортирует пакет ${name} (план, раздел 5.2).`;
  const paths = barred.map((name) => ({ name, message: message(name) }));
  // a subpath (react-dom/client, three/addons/...) is the same package
  const subpaths = barred.map((name) => ({
    group: [`${name}/*`, `${name}/**`],
    message: message(name),
  }));
  return {
    files: [`src/${layer}/**/*.{ts,tsx}`],
    rules: { 'no-restricted-imports': ['error', { paths, patterns: [...patterns, ...subpaths] }] },
  };
}

/** Raw HTML is never written into the page: text goes through React nodes (plan, section 5.1). */
const NO_RAW_HTML = [
  {
    selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    message: 'dangerouslySetInnerHTML запрещён: текст выводится узлами React.',
  },
  {
    selector: 'MemberExpression[property.name=/^(innerHTML|outerHTML)$/]',
    message: 'innerHTML и outerHTML запрещены: разметка строится узлами.',
  },
  {
    selector: 'MemberExpression[computed=true][property.value=/^(innerHTML|outerHTML)$/]',
    message: 'innerHTML и outerHTML запрещены и через квадратные скобки: разметка строится узлами.',
  },
  {
    selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
    message: 'insertAdjacentHTML запрещён: разметка строится узлами.',
  },
  {
    selector:
      "CallExpression[callee.object.name='document'][callee.property.name=/^(write|writeln)$/]",
    message: 'document.write запрещён: разметка строится узлами.',
  },
];

/**
 * import() is not checked by no-restricted-imports: it would bypass the layer table and the
 * built-ins rule of the host-side tools, so neither src/ nor those tools use it.
 */
const NO_DYNAMIC_IMPORT = {
  selector: 'ImportExpression',
  message:
    'import() обходит проверку импортов слоёв и служебных команд: импорт пишется статически.',
};

export default defineConfig(
  includeIgnoreFile(gitignore),
  includeIgnoreFile(prettierignore),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: false, skipComments: false }],
      'max-depth': ['error', 4],
      'no-restricted-syntax': ['error', ...NO_RAW_HTML],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    ...reactHooks.configs.flat.recommended,
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', ...NO_RAW_HTML, NO_DYNAMIC_IMPORT] },
  },
  ...Object.keys(LAYERS).map(layerBoundaries),
  {
    files: ['*.{ts,mjs}', 'tools/**/*.{ts,mjs}', 'tests/**/*.{ts,mjs}', 'research/tools/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // Commands that run outside the sandbox (git, gh, the review log) use Node built-ins only.
    files: [
      'tools/pre-push.mjs',
      'tools/review-gate.mjs',
      'tools/ci-status.mjs',
      'tools/setup.mjs',
      'tools/check.mjs',
      'tools/hook/**',
      'tools/lib/**',
      'tools/repo/rules.mjs',
      'research/tools/*.mjs',
    ],
    rules: {
      'no-restricted-syntax': ['error', ...NO_RAW_HTML, NO_DYNAMIC_IMPORT],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!node:|\\.)',
              message:
                'Служебная команда вне песочницы импортирует только модули node: (план, раздел 16).',
            },
          ],
        },
      ],
    },
  },
);
