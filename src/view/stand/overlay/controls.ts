import type { NicheForm } from '../../../data/index';
import { element } from '../dom';
import { PLATES } from './plates';
import { MAX_K } from './render';

export function button(text: string, hint?: string): HTMLButtonElement {
  const node = element('button', undefined, text);
  node.type = 'button';
  if (hint) {
    node.title = hint;
    node.setAttribute('aria-label', hint);
  }
  return node;
}

export function range(name: string, min: number, max: number, value: number, step = 1) {
  const input = element('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  input.setAttribute('aria-label', name);
  return input;
}

/** The stage on the stand in the reading of the headlamp recess the overlay shows. */
export const standLink = (form: NicheForm): string =>
  form === 'funnel' ? '?stage=front&lines=0' : `?stage=front&lines=0&niche=${form}`;

export function heading() {
  const bar = element('header', 'match-head');
  const back = element('a', undefined, '← 3D-стенд');
  back.href = standLink('funnel');
  const nav = element('div', 'match-row match-picker');
  const prev = button('‹', 'Предыдущий снимок');
  const next = button('›', 'Следующий снимок');
  const list = element('select');
  list.setAttribute('aria-label', 'Снимок');
  for (const plate of PLATES) {
    const option = element('option', undefined, plate.label);
    option.value = plate.file;
    list.append(option);
  }
  const count = element('span', 'match-metadata');
  nav.append(prev, list, next);
  bar.append(back, element('h1', undefined, 'Лобовая часть'), nav, count);
  return { bar, back, list, prev, next, count };
}

export type Mode = 'photo' | 'model' | 'mix';

export function blending(photo: HTMLCanvasElement, model: HTMLCanvasElement) {
  const row = element('div', 'match-row match-blend');
  const buttons = { photo: button('Фото'), model: button('Модель'), mix: button('Наложение') };
  const amount = range('Непрозрачность модели', 0, 100, 50);
  const value = element('output');
  const swap = button('Фото ⇄ Модель', 'Сменить фото и модель');
  swap.className = 'match-flip';
  swap.append(element('kbd', undefined, 'Пробел'));
  swap.title = 'Сменить фото и модель по пробелу';
  swap.setAttribute('aria-keyshortcuts', 'Space');
  const group = element('div', 'match-modes');
  group.append(buttons.photo, buttons.model, buttons.mix);
  row.append(group, amount, value, swap);
  let mode: Mode = 'mix';
  let preferred: Mode = 'mix';
  let available = false;
  function select(which: Mode): void {
    mode = which;
    if (available) preferred = which;
    for (const [id, node] of Object.entries(buttons)) {
      node.setAttribute('aria-pressed', String(id === mode));
    }
    photo.hidden = mode === 'model';
    model.hidden = mode === 'photo';
    model.style.opacity = mode === 'mix' ? String(amount.valueAsNumber / 100) : '1';
    value.value = amount.value + ' %';
    row.dataset.mode = mode;
  }
  function toggle(): void {
    if (available) select(mode === 'photo' ? 'model' : 'photo');
  }
  swap.onclick = toggle;
  buttons.photo.onclick = () => {
    select('photo');
  };
  buttons.model.onclick = () => {
    select('model');
  };
  buttons.mix.onclick = () => {
    select('mix');
  };
  amount.oninput = () => {
    select('mix');
  };
  return {
    row,
    toggle,
    enable(ready: boolean) {
      available = ready;
      for (const control of [buttons.photo, buttons.mix, amount, swap]) control.disabled = !ready;
      select(ready ? preferred : 'model');
    },
  };
}

export function measurements() {
  const row = element('div', 'match-row match-tools');
  const lens = range('Радиальная дисторсия', -MAX_K * 100, MAX_K * 100, 0, 0.1);
  const k = element('output');
  const reset = button('↺', 'Вернуть дисторсию снимка');
  const marks = button('Точки');
  marks.setAttribute('aria-pressed', 'false');
  const bumper = button('Бампер');
  bumper.title = 'Показать или скрыть передний бампер с креплениями';
  const markers = button('Верхние фонари');
  markers.title = 'Показать или скрыть оба габаритных фонаря над стёклами';
  const niche = button('Ниша-лоток');
  niche.title =
    'Стало: ниша фары лотком с плоским дном. Выключено — было: воронка до ободка. Клавиша N';
  niche.setAttribute('aria-keyshortcuts', 'N');
  const legend = element('div', 'match-key');
  legend.append(
    element('span', undefined, '○ Опора'),
    element('span', undefined, '○ Контроль'),
    element('span', undefined, '+ Модель'),
  );
  legend.hidden = true;
  const summary = element('span', 'match-metadata');
  const label = element('label', 'match-row match-lens', 'Дисторсия');
  label.append(lens, k);
  row.append(label, reset, marks, bumper, markers, niche, summary);
  return { row, lens, k, reset, marks, bumper, markers, niche, legend, summary };
}
