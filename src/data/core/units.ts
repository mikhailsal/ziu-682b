// Units of the source data (plan, section 5.4). Values stay in the unit the source prints them in:
// millimetres on drawings, kgf/cm² on gauges. The scene is built in metres (plan, section 7.1).

export const UNITS = {
  mm: 'мм',
  m: 'м',
  m2: 'м²',
  deg: '°',
  rad: 'рад',
  kg: 'кг',
  kgf: 'кгс',
  'kgf/cm2': 'кгс/см²',
  l: 'л',
  'm3/min': 'м³/мин',
  kW: 'кВт',
  V: 'В',
  A: 'А',
  rpm: 'об/мин',
  'km/h': 'км/ч',
  'm/s2': 'м/с²',
  s: 'с',
  permille: '‰',
  pcs: 'шт.',
  '1': '',
} as const;

export type Unit = keyof typeof UNITS;

/** Millimetres of the sources to metres of the scene. */
export function mmToM(mm: number): number {
  return mm / 1000;
}
