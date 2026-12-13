// The parts stand (plan, section 7.6): stand.html?part=<id> shows one part on a turntable with its
// count, ?stage=<id> the parts of an acceptance stage on the accepted shell, an unknown or missing
// id the list of parts, ?sheet=<id> assembles a comparison sheet.
import { FRONT_SHEET_IDS, NICHE_FORMS, type FrontSheetId, type NicheForm } from '../../data/index';
import { QUALITY_LEVELS, partBuilders } from '../../model/index';
import { LOOKS, type Look } from '../look/materials';
import { element } from './dom';
import { mountFrontSheet } from './frontSheet';
import { parseStandOptions, STAND_STAGES, VIEW_PRESETS, type StandOptions } from './options';
import { mountOverlay } from './overlay/overlay';
import { mountSheet } from './sheet';
import {
  countLine,
  countPart,
  defaultLook,
  partSubject,
  STAGE_TITLES,
  stageSubject,
  sumCounts,
  titleOf,
  type PartCount,
} from './stage';
import type { StandSubject } from './standScene';
import { mountViewer } from './viewer';

function isFrontSheet(id: string): id is FrontSheetId {
  return (FRONT_SHEET_IDS as readonly string[]).includes(id);
}

function partList(root: HTMLElement, requested: string | null): void {
  const main = element('main', 'stand-list');
  main.append(element('h1', undefined, 'Стенд узлов'));
  if (requested !== null) {
    main.append(element('p', 'stand-warning', `Узла «${requested}» нет. Выберите узел из списка.`));
  }
  const stages = element('ul', 'stand-stages');
  for (const stage of STAND_STAGES) {
    const item = element('li');
    const anchor = element('a', undefined, `Стадия приёмки: ${STAGE_TITLES[stage].toLowerCase()}`);
    anchor.href = `?stage=${stage}`;
    item.append(anchor, element('code', undefined, `stage=${stage}`));
    stages.append(item);
  }
  main.append(stages);
  main.append(link('Наложение на фотографии', { overlay: '2078334' }, false));
  // `npm run shots` reads the parts from this list by its class (tools/capture-shots.mjs)
  const list = element('ul', 'stand-parts');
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

/** The two readings of the headlamp recess as the owner compares them. */
const NICHE_TITLES: Readonly<Record<NicheForm, string>> = {
  funnel: 'ниша: воронка (было)',
  tray: 'ниша: лоток (стало)',
};

function link(text: string, params: Record<string, string>, current: boolean): HTMLAnchorElement {
  const anchor = element('a', current ? 'stand-current' : undefined, text);
  anchor.href = `?${new URLSearchParams(params).toString()}`;
  if (current) anchor.setAttribute('aria-current', 'true');
  return anchor;
}

/**
 * The links of the stand: the view, the level of quality and the look; `subject` is what is shown
 * and `shownLook` the look it is shown in, named in the address or not.
 */
function toolbar(
  options: StandOptions,
  subject: Record<string, string>,
  shownLook: Look,
): HTMLElement {
  const nav = element('nav', 'stand-toolbar');
  nav.setAttribute('aria-label', 'Ракурс, качество и облик');
  const withoutView = {
    quality: options.quality,
    ...(options.lines ? {} : { lines: '0' }),
    ...(options.look === null ? {} : { look: options.look }),
  };
  const plain = { ...withoutView, ...(options.view === null ? {} : { view: options.view }) };
  const recess = (niche: NicheForm) => (niche === 'funnel' ? {} : { niche });
  const kept = { ...plain, ...recess(options.niche) };
  const row = element('p');
  row.append(
    link(
      'свободный',
      { ...subject, ...withoutView, ...recess(options.niche) },
      options.view === null,
    ),
  );
  for (const view of VIEW_PRESETS)
    row.append(link(view, { ...subject, ...kept, view }, options.view === view));
  const levels = element('p');
  for (const quality of QUALITY_LEVELS)
    levels.append(link(quality, { ...subject, ...kept, quality }, options.quality === quality));
  const looks = element('p');
  for (const look of LOOKS)
    looks.append(link(look, { ...subject, ...kept, look }, shownLook === look));
  nav.append(row, levels, looks);
  if (subject.stage === 'front') {
    const forms = element('p');
    for (const niche of NICHE_FORMS) {
      const params = { ...subject, ...plain, ...recess(niche) };
      forms.append(link(NICHE_TITLES[niche], params, options.niche === niche));
    }
    const overlay = { overlay: '2078334', ...recess(options.niche) };
    nav.append(forms, link('Наложение на фото', overlay, false));
  }
  nav.append(
    element(
      'p',
      'stand-meta',
      'ЛКМ — поворот · ПКМ — сдвиг · Колесо — масштаб · Home — исходный вид',
    ),
  );
  return nav;
}

function countTable(counts: readonly PartCount[]): HTMLElement {
  const table = element('table', 'stand-counts');
  const row = (cells: readonly string[], tag: 'th' | 'td'): HTMLElement => {
    const line = element('tr');
    for (const cell of cells) line.append(element(tag, undefined, cell));
    return line;
  };
  table.append(row(['Узел', 'Счёт узла'], 'th'));
  for (const count of counts) table.append(row([titleOf(count.id), countLine(count)], 'td'));
  table.append(row(['Всего', countLine(sumCounts(counts, 'all'))], 'td'));
  const details = element('details', 'stand-stats');
  details.append(element('summary', undefined, 'Счёт узлов'), table);
  return details;
}

interface Shown {
  readonly title: string;
  readonly meta: string;
  readonly address: Record<string, string>;
  readonly subject: StandSubject;
  readonly look: Look;
}

function show(root: HTMLElement, options: StandOptions, shown: Shown): () => void {
  const counts = shown.subject.parts.map((part) => countPart(part, shown.look));
  const total = sumCounts(counts, 'all');
  const main = element('main', 'stand-part');
  const header = element('header', 'stand-header');
  header.append(
    element('h1', undefined, shown.title),
    element('p', 'stand-meta', `${shown.meta} · качество ${options.quality} · облик ${shown.look}`),
    toolbar(options, shown.address, shown.look),
    counts.length === 1 ? element('p', 'stand-count', countLine(total)) : countTable(counts),
  );
  const canvas = element('canvas', 'stand-canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    `«${shown.title}» на поворотном столе. Левая кнопка и стрелки поворачивают, правая кнопка сдвигает, колесо меняет масштаб. Home возвращает исходный вид.`,
  );
  canvas.dataset.triangles = String(total.triangles);
  canvas.dataset.sceneCalls = String(total.sceneCalls);
  canvas.dataset.shadowCalls = String(total.shadowCalls);
  canvas.dataset.geometryBytes = String(total.geometryBytes);
  main.append(header, canvas);
  root.append(main);
  const cleanup = mountViewer(canvas, shown.subject, options, shown.look);
  if (canvas.dataset.webgl === 'unavailable') {
    main.append(element('p', 'stand-warning', 'Узел не показан: браузер не дал WebGL2.'));
  }
  return cleanup;
}

/** Fills the page from its address; returns a function that frees the WebGL resources. */
export function mountStand(root: HTMLElement, search: string): () => void {
  const query = new URLSearchParams(search);
  const plate = query.get('overlay');
  const options = parseStandOptions(search);
  if (plate !== null) {
    return mountOverlay(root, plate, { sunOn: query.get('sun') === '1', niche: options.niche });
  }
  if (options.sheet !== null) {
    return isFrontSheet(options.sheet)
      ? mountFrontSheet(root, options, options.sheet)
      : mountSheet(root, options, options.sheet);
  }
  if (options.stage !== null) {
    return show(root, options, {
      title: STAGE_TITLES[options.stage],
      meta: `стадия ${options.stage}, узлы на новой лобовой части`,
      address: { stage: options.stage },
      subject: stageSubject(options.stage, options.quality, options.niche),
      look: options.look ?? 'final',
    });
  }
  const part = options.part;
  if (part === null || !Object.hasOwn(partBuilders, part)) {
    partList(root, part);
    return () => undefined;
  }
  return show(root, options, {
    title: titleOf(part),
    meta: part,
    address: { part },
    subject: partSubject(part, options.quality, options.niche),
    look: options.look ?? defaultLook(part),
  });
}
