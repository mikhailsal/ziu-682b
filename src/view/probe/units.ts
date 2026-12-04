// The 18 units with an internal structure (plan, section 7.3). The detail counts are PLAUSIBLE
// numbers between 20 and 60 chosen for the probe, not read from the lists of features of the
// units; the real counts come with the model. The zones place the units on the vehicle.
export type Zone = 'under' | 'cab' | 'roof' | 'salon';

export interface UnitSpec {
  name: string;
  zone: Zone;
  /** Inner details of the unit that stand as separate objects when the unit is selected. */
  details: number;
}

export const UNITS: readonly UnitSpec[] = [
  { name: 'компрессор ЭК-4В', zone: 'under', details: 44 },
  { name: 'тяговый двигатель ДК-210А-3', zone: 'under', details: 52 },
  { name: 'групповой контроллер ЭКГ-20Б-1', zone: 'under', details: 58 },
  { name: 'тормозной механизм колеса', zone: 'under', details: 36 },
  { name: 'тормозной кран', zone: 'cab', details: 30 },
  { name: 'регулятор давления АК-11Б', zone: 'under', details: 24 },
  { name: 'предохранительный клапан', zone: 'under', details: 20 },
  { name: 'обратный клапан компрессора', zone: 'under', details: 22 },
  { name: 'привод двери', zone: 'salon', details: 34 },
  { name: 'ведущий мост', zone: 'under', details: 60 },
  { name: 'токоприёмник с головкой', zone: 'roof', details: 48 },
  { name: 'штангоуловитель', zone: 'roof', details: 26 },
  { name: 'мотор-генератор', zone: 'under', details: 46 },
  { name: 'пневмоэлемент подвески', zone: 'under', details: 28 },
  { name: 'регулятор уровня ЛАЗ-699А', zone: 'under', details: 32 },
  { name: 'рулевой механизм с гидроусилителем', zone: 'cab', details: 50 },
  { name: 'печь салона с заслонкой', zone: 'salon', details: 38 },
  { name: 'автоматический выключатель АВ-8А-1', zone: 'cab', details: 40 },
];

/** Box of a zone in metres: [x0, x1, y0, y1, z0, z1]; the vehicle is 12 m long, x runs along it. */
export const ZONES: Record<Zone, readonly [number, number, number, number, number, number]> = {
  under: [-5, 4, 0.25, 0.85, -1, 1],
  cab: [4.3, 5.7, 1.2, 2.2, -0.9, 0.9],
  roof: [-1, 2.5, 3.05, 3.4, -0.5, 0.5],
  salon: [-4, 3, 1.0, 2.0, -1.0, 1.0],
};

/** A small seeded generator (mulberry32): the same scene every time. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
