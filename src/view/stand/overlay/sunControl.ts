// The row of the photo stand that lights the model with the sun of the frame: a switch, the two
// angles and where the estimate comes from.
import { element } from '../dom';
import { button, range } from './controls';
import type { Plate } from './plates';
import {
  AZIMUTH_RANGE,
  ELEVATION_RANGE,
  PLATE_SUN,
  STAND_SUN,
  sunNote,
  type SunAngles,
} from './sun';

function slider(text: string, name: string, limits: readonly [number, number], hint: string) {
  const input = range(name, limits[0], limits[1], limits[0]);
  const value = element('output');
  const label = element('label', 'match-row match-lens', text);
  label.title = hint;
  label.append(input, value);
  return { input, value, label };
}

/** `changed` is called when the light of the model has to be drawn again. */
export function sunControl(changed: () => void, on = false) {
  const row = element('div', 'match-row match-tools match-sun');
  const toggle = button('Солнце кадра');
  toggle.title = 'Осветить модель с той стороны, откуда солнце светит на снимке, с тенями';
  const azimuth = slider(
    'Азимут',
    'Азимут солнца',
    AZIMUTH_RANGE,
    '0° прямо перед машиной, плюс к борту с дверями',
  );
  const elevation = slider('Высота', 'Высота солнца', ELEVATION_RANGE, 'Над дорогой');
  const reset = button('↺', 'Вернуть оценку солнца для этого снимка');
  const note = element('span', 'match-metadata');
  row.append(toggle, azimuth.label, elevation.label, reset, note);
  let estimate: SunAngles = STAND_SUN;
  function show(): void {
    toggle.setAttribute('aria-pressed', String(on));
    for (const control of [azimuth.input, elevation.input, reset]) control.disabled = !on;
    azimuth.value.value = `${azimuth.input.value}°`;
    elevation.value.value = `${elevation.input.value}°`;
  }
  function restore(): void {
    azimuth.input.value = String(Math.round(estimate.azimuth));
    elevation.input.value = String(Math.round(estimate.elevation));
    show();
  }
  toggle.onclick = () => {
    on = !on;
    show();
    changed();
  };
  reset.onclick = () => {
    restore();
    changed();
  };
  azimuth.input.oninput = elevation.input.oninput = () => {
    show();
    changed();
  };
  restore();
  return {
    row,
    /** The estimate of the frame goes into the sliders; the switch keeps its state. */
    load(plate: Plate): void {
      estimate = PLATE_SUN[plate.file] ?? STAND_SUN;
      note.textContent = sunNote(plate.file);
      restore();
    },
    on: () => on,
    /** The sun to light the model with, or null for the light of the stand. */
    angles(): SunAngles | null {
      if (!on) return null;
      return { azimuth: azimuth.input.valueAsNumber, elevation: elevation.input.valueAsNumber };
    },
  };
}
