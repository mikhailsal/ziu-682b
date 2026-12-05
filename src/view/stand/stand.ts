// The parts stand (plan, section 7.6): stand.html?part=<id> shows one part on a turntable, an unknown
// or missing id shows the list of parts, ?sheet=<id> assembles a comparison sheet of the body form.
import { catalogById } from '../../data/index';
import { QUALITY_LEVELS, partBuilders } from '../../model/index';
import { parseStandOptions, VIEW_PRESETS, type StandOptions } from './options';
import { element } from './dom';
import { mountSheet } from './sheet';
import { mountViewer } from './viewer';

function titleOf(id: string): string {
  return catalogById.get(id)?.title ?? id;
}

function partList(root: HTMLElement, requested: string | null): void {
  const main = element('main', 'stand-list');
  main.append(element('h1', undefined, 'Стенд узлов'));
  if (requested !== null) {
    main.append(element('p', 'stand-warning', `Узла «${requested}» нет. Выберите узел из списка.`));
  }
  const list = element('ul');
  for (const id of Object.keys(partBuilders).sort()) {
    const item = element('li');
    const link = element('a', undefined, titleOf(id));
    link.href = `?part=${encodeURIComponent(id)}`;
    item.append(link, element('code', undefined, id));
    list.append(item);
  }
  main.append(list);
  root.append(main);
  document.body.dataset.ready = 'true';
}

function link(text: string, params: Record<string, string>, current: boolean): HTMLAnchorElement {
  const anchor = element('a', current ? 'stand-current' : undefined, text);
  anchor.href = `?${new URLSearchParams(params).toString()}`;
  if (current) anchor.setAttribute('aria-current', 'true');
  return anchor;
}

function toolbar(options: StandOptions, part: string): HTMLElement {
  const nav = element('nav', 'stand-toolbar');
  nav.setAttribute('aria-label', 'Ракурс и качество');
  const base = { part, quality: options.quality };
  const views = element('p');
  views.append(link('свободный', base, options.view === null));
  for (const view of VIEW_PRESETS)
    views.append(link(view, { ...base, view }, options.view === view));
  const levels = element('p');
  for (const quality of QUALITY_LEVELS) {
    const params = { part, quality, ...(options.view === null ? {} : { view: options.view }) };
    levels.append(link(quality, params, options.quality === quality));
  }
  nav.append(views, levels);
  return nav;
}

function partView(root: HTMLElement, options: StandOptions, part: string): () => void {
  const builder = partBuilders[part];
  if (builder === undefined) throw new Error(`no builder for ${part}`);
  const built = builder(options.quality);
  const main = element('main', 'stand-part');
  const header = element('header', 'stand-header');
  header.append(
    element('h1', undefined, titleOf(part)),
    element('p', 'stand-meta', `${part} · качество ${options.quality}`),
    toolbar(options, part),
  );
  const canvas = element('canvas', 'stand-canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    `Узел «${titleOf(part)}» на поворотном столе. Перетаскивание и стрелки поворачивают, колесо приближает.`,
  );
  main.append(header, canvas);
  root.append(main);
  const cleanup = mountViewer(canvas, built, options);
  if (canvas.dataset.webgl === 'unavailable') {
    main.append(element('p', 'stand-warning', 'Узел не показан: браузер не дал WebGL2.'));
  }
  return cleanup;
}

/** Fills the page from its address; returns a function that frees the WebGL resources. */
export function mountStand(root: HTMLElement, search: string): () => void {
  const options = parseStandOptions(search);
  if (options.sheet !== null) return mountSheet(root, options, options.sheet);
  const part = options.part;
  if (part === null || !Object.hasOwn(partBuilders, part)) {
    partList(root, part);
    return () => undefined;
  }
  return partView(root, options, part);
}
