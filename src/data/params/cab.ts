// Cab: fixed dimensions and dial ranges (extract 01, section 4.5; extract 05, sections 2 and 3).
// The extracts give no coordinates of the cab equipment: its place is an estimate (`layout.ts`).
import { fromSource } from '../core/quantity';
import { book, dim, plain, ref, type ParamEntry } from './refs';

export const cabParams: readonly ParamEntry[] = [
  dim(
    'cab',
    false,
    fromSource(
      'cab.gauge-sweep',
      'Угол шкалы манометра МД-213',
      250,
      'deg',
      'document',
      book(179),
      {
        note: 'В книге «около 250 градусов».',
      },
    ),
  ),
  dim(
    'cab',
    false,
    fromSource(
      'cab.wiper-sweep',
      'Размах щётки стеклоочистителя',
      90,
      'deg',
      'document',
      book(186, undefined, '90 +- 8 градусов, до с. 187'),
    ),
  ),
  dim(
    'cab',
    false,
    fromSource(
      'cab.wiper-switch-low',
      'Положение переключателя стеклоочистителя: малая скорость',
      45,
      'deg',
      'document',
      book(187, '152', 'от нуля'),
    ),
  ),
  dim(
    'cab',
    false,
    fromSource(
      'cab.wiper-switch-high',
      'Положение переключателя стеклоочистителя: большая скорость',
      90,
      'deg',
      'document',
      book(187, '152', 'от нуля'),
    ),
  ),
  dim(
    'cab',
    false,
    fromSource(
      'cab.steering-turns',
      'Число оборотов рулевого колеса от упора до упора',
      5,
      'pcs',
      'document',
      ref('book', undefined, undefined, 'выписка 02: сошка качается на 76 градусов за 5 оборотов'),
    ),
  ),
  dim(
    'cab',
    true,
    fromSource(
      'cab.pedal-spacing',
      'Расстояние между педалями',
      300,
      'mm',
      'reconstruction',
      ref('book', undefined, '50', 'выписка 02: размер 300 мм на рис. 50, смысл неуверенный'),
      {
        note: 'Вывод: расстояние между педалями; см. открытый вопрос chassis-linkage-dimensions.',
      },
    ),
  ),
  dim(
    'cab',
    true,
    fromSource(
      'cab.steering-axis-offset',
      'Положение оси рулевого колеса от левого борта',
      694,
      'mm',
      'reconstruction',
      book(6, '1', 'план'),
      {
        note: 'Подпись «694» стоит у рулевого колеса; смысл не подписан (вывод).',
      },
    ),
  ),
  dim(
    'cab',
    false,
    fromSource(
      'cab.partition-oblique',
      'Косая часть перегородки кабины',
      490,
      'mm',
      'reconstruction',
      book(6, '1', 'план'),
      {
        note: 'Читается неуверенно.',
      },
    ),
  ),
  plain(
    fromSource(
      'cab.speedometer-counter',
      'Предел счётчика пробега спидометра',
      99999.9,
      '1',
      'document',
      book(179, undefined, 'СП-120, до с. 180'),
    ),
  ),
];
