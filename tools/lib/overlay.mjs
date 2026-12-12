// Host only, like tools/shots.mjs. Only the scans with fitted cameras may enter the local stand.
// Do not import the app on the host, overwrite a file, or follow links through the output path.
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot, useHostPath } from './git.mjs';

/** @param {string} root */
export function overlayFiles(root) {
  const data = readFileSync(join(root, 'src/view/stand/overlay/plates.ts'), 'utf8');
  return Array.from(data.matchAll(/\bfile:\s*'((?:tp)?\d+\.jpg)'/gu), (m) => m[1] ?? '');
}

/** @param {string} root */
function prepare(root) {
  if (process.env.CI) throw new Error('Снимки для наложения доступны только локально.');
  const out = join(root, 'shots', 'overlay');
  for (const path of [join(root, 'shots'), out]) {
    if (!existsSync(path)) mkdirSync(path);
    if (!lstatSync(path).isDirectory()) throw new Error(path);
  }
  const files = overlayFiles(root);
  let count = 0;
  for (const file of files) {
    const directory = file.startsWith('tp') ? 'research/raw/photos' : 'ref-photo';
    const src = join(process.env.ZIU_SAMPLES_ROOT ?? root, directory, file);
    const dest = join(out, file);
    if (!existsSync(src) || !lstatSync(src).isFile()) {
      process.stdout.write(`Нет снимка ${file}\n`);
      continue;
    }
    if (!existsSync(dest)) copyFileSync(src, dest, constants.COPYFILE_EXCL);
    if (!lstatSync(dest).isFile() || !readFileSync(dest).equals(readFileSync(src))) {
      throw new Error(`Копия ${file} отличается от оригинала. Проверьте shots/overlay/.`);
    }
    count += 1;
  }
  process.stdout.write(
    `Наложение, ${String(count)} из ${String(files.length)} · stand.html?overlay=2078334\n`,
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  useHostPath();
  prepare(repoRoot());
}
