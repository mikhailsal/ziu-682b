// The local photo stand. The photograph and the rendered canvas are never fitted separately.
import { element } from '../dom';
import { loadSample, type LoadedSample } from '../samples';
import { compare, rms } from './camera';
import { blending, button, heading, measurements } from './controls';
import { PLATES, type Plate } from './plates';
import { modelLayer } from './render';
import { sunControl } from './sunControl';
import { viewport } from './viewport';

type View = ReturnType<typeof viewport>;

function magnification(view: View) {
  const row = element('div', 'match-row match-zoom');
  const front = button('Лоб');
  const full = button('Весь кадр');
  const less = button('−', 'Отдалить');
  const more = button('+', 'Приблизить');
  less.onclick = () => {
    view.zoom(1 / 1.3);
  };
  more.onclick = () => {
    view.zoom(1.3);
  };
  front.onclick = () => {
    view.fit(true);
  };
  full.onclick = () => {
    view.fit(false);
  };
  row.append(less, view.scaleText, more, front, full);
  return row;
}

function placeScan(target: HTMLCanvasElement, plate: Plate, sample: LoadedSample): string {
  target.width = plate.width;
  target.height = plate.height;
  if (!sample.found)
    return 'Нет снимка. Для подготовки местных фотографий запустите node tools/lib/overlay.mjs.';
  const { image, sha12 } = sample;
  try {
    if (
      image.width !== plate.width ||
      image.height !== plate.height ||
      (sha12 !== null && sha12 !== plate.sha12)
    ) {
      return 'Снимок отличается от размеченного оригинала. Совмещение отключено.';
    }
    const context = target.getContext('2d');
    if (!context) return 'Браузер не открыл холст фотографии.';
    context.drawImage(image, 0, 0);
    return '';
  } finally {
    image.close();
  }
}

function diagnostics(view: View, model: ReturnType<typeof modelLayer>, sunOn: boolean) {
  const controls = measurements();
  const { lens, k, reset, marks, bumper, markers, legend, summary } = controls;
  let current: Plate | undefined;
  let activeLens = 0;
  const sun = sunControl(() => {
    if (current) paint(current, activeLens);
  }, sunOn);
  let showBumper = true;
  let showMarkers = true;
  function drawMarks(rows: ReturnType<typeof compare>): void {
    const points = showMarkers ? rows : rows.filter((m) => m.key !== 'ml' && m.key !== 'mr');
    view.mark(points, !legend.hidden);
  }
  function paint(plate: Plate, coefficient: number, first = false): void {
    const rows = compare(plate, coefficient);
    activeLens = coefficient;
    if (first) view.show(plate, rows);
    bumper.setAttribute('aria-pressed', String(showBumper));
    markers.setAttribute('aria-pressed', String(showMarkers));
    const show = { bumper: showBumper, markers: showMarkers, sun: sun.angles() };
    model.render(plate, coefficient, show);
    drawMarks(rows);
    k.value =
      (coefficient * 100).toLocaleString('ru-RU', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 2,
      }) + ' %';
    const fit = rows.filter((m) => !m.check),
      checks = rows.filter((m) => m.check);
    const pixels = (n: number) => n.toFixed(1).replace('.', ',');
    summary.textContent = `СКО ${pixels(rms(fit))} пкс · контроль ${pixels(rms(checks))} пкс`;
    summary.title = `Средняя квадратичная ошибка на оригинале. Опорных точек ${String(fit.length)}, проверочных ${String(checks.length)}. Максимум ${pixels(Math.max(...rows.map((m) => m.distance)))} пкс.`;
  }
  function restore(plate: Plate, first = false): void {
    lens.value = String(plate.pose[9] * 100);
    paint(plate, plate.pose[9], first);
  }
  bumper.onclick = () => {
    showBumper = !showBumper;
    if (current) paint(current, activeLens);
  };
  markers.onclick = () => {
    showMarkers = !showMarkers;
    if (current) paint(current, activeLens);
  };
  lens.oninput = () => {
    if (current) paint(current, lens.valueAsNumber / 100);
  };
  reset.onclick = () => {
    if (current) restore(current);
  };
  marks.onclick = () => {
    legend.hidden = !legend.hidden;
    marks.setAttribute('aria-pressed', String(!legend.hidden));
    if (current) drawMarks(compare(current, activeLens));
  };
  return {
    row: controls.row,
    sun,
    legend,
    load(plate: Plate) {
      current = plate;
      showBumper = !plate.bumperRemoved;
      sun.load(plate);
      restore(plate, true);
    },
  };
}

function hotkeys(change: (step: number) => void, swap: () => void, view: View) {
  function key(e: KeyboardEvent): void {
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement
    )
      return;
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
      if (!e.repeat) swap();
    } else if (e.key === 'ArrowRight') change(1);
    else if (e.key === 'ArrowLeft') change(-1);
    else if (e.key === '+' || e.key === '=') view.zoom(1.3);
    else if (e.key === '-') view.zoom(1 / 1.3);
    else if (e.key === '0') view.fit(true);
    else return;
    e.preventDefault();
  }
  window.addEventListener('keydown', key);
  return () => {
    window.removeEventListener('keydown', key);
  };
}

function focusAfterClick(main: HTMLElement, view: View): void {
  // Mouse users can press space immediately after picking a photo or changing the opacity.
  main.addEventListener('click', (event) => {
    if (event.detail && event.target instanceof Element && event.target.closest('button,input'))
      view.stage.focus({ preventScroll: true });
  });
}

/** The address names the frame and keeps the sun of the frame switched on. */
function address(plate: Plate, lit: boolean): void {
  history.replaceState(null, '', `?overlay=${plate.file.slice(0, -4)}${lit ? '&sun=1' : ''}`);
}

export function mountOverlay(root: HTMLElement, id: string, sunOn = false): () => void {
  const main = element('main', 'match');
  const head = heading();
  const view = viewport();
  const blend = blending(view.photo, view.model);
  const warn = element('p', 'match-warning');
  warn.setAttribute('role', 'status');
  const controls = element('div', 'match-controls');
  controls.append(blend.row, magnification(view));
  main.append(head.bar, view.stage, controls);
  root.append(main);
  view.stage.append(warn);
  if (
    !view.model.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true })
  ) {
    warn.textContent = 'Для наложения нужен WebGL2.';
    document.body.dataset.ready = 'true';
    return view.dispose;
  }
  const model = modelLayer(view.model);
  const details = diagnostics(view, model, sunOn);
  view.stage.append(details.legend);
  main.append(details.row, details.sun.row);
  let revision = 0;
  async function choose(index: number): Promise<void> {
    const plate = PLATES[index];
    if (!plate) return;
    document.body.dataset.ready = 'false';
    const serial = ++revision;
    head.list.selectedIndex = index;
    head.count.textContent = `${String(index + 1)} / ${String(PLATES.length)} · ${plate.file}`;
    address(plate, details.sun.on());
    warn.hidden = false;
    warn.textContent = 'Загрузка снимка…';
    const sample = await loadSample('./shots/overlay/', plate.file);
    if (serial !== revision) {
      if (sample.found) sample.image.close();
      return;
    }
    const reason = placeScan(view.photo, plate, sample);
    warn.textContent = reason;
    warn.hidden = reason === '';
    details.load(plate);
    blend.enable(reason === '');
    document.body.dataset.ready = 'true';
  }
  const change = (step: number) => {
    void choose((head.list.selectedIndex + step + PLATES.length) % PLATES.length);
  };
  head.prev.onclick = () => {
    change(-1);
  };
  head.next.onclick = () => {
    change(1);
  };
  head.list.onchange = () => {
    change(0);
    view.stage.focus({ preventScroll: true });
  };
  focusAfterClick(main, view);
  details.sun.row.addEventListener('click', () => {
    const plate = PLATES[head.list.selectedIndex];
    if (plate) address(plate, details.sun.on());
  });
  const unbind = hotkeys(change, blend.toggle, view);
  const initial = PLATES.findIndex((p) => p.file === id + '.jpg');
  void choose(Math.max(0, initial));
  return () => {
    revision += 1;
    unbind();
    model.dispose();
    view.dispose();
  };
}
