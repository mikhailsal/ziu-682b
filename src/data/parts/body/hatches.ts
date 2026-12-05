// Hatches with lids on their own joints: ventilation hatches of the roof (opened by an inspection
// action in milestone К), side hatches and floor hatches (built closed, opened in later milestones).
import { book, ref } from '../../params/refs';
import type { CatalogPart, Joint } from '../part';
import { joint, part, rad, v } from '../build';
import { floorHatches, sideHatches, type HatchRecord } from './hatchTable';

export const ROOF_HATCH_KEYS = ['cab', '1', '2', '3', '4'] as const;

export function roofHatchId(key: string): string {
  return `roof.hatch-${key}`;
}

function roofHatchPart(key: (typeof ROOF_HATCH_KEYS)[number]): CatalogPart {
  const fromFront = v(key === 'cab' ? 'roof.hatch-cab-from-front' : `roof.hatch-${key}-from-front`);
  const centre = v('layout.front-contour-x') - fromFront;
  const lid: Joint = joint({
    id: `${roofHatchId(key)}/lid`,
    kind: 'revolute',
    axis: [0, 0, 1],
    pivot: [centre - v('roof.hatch-length') / 2, v('roof.hatch-surface-y'), 0],
    range: [0, rad(v('roof.hatch-open-angle'))],
    unit: 'rad',
    fidelity: 'reconstruction',
    src: book(31, '22', 'рычажный механизм люка; угол и положение петель оценены'),
    note: 'Крышка поднимается передней кромкой вокруг петли у задней кромки (вывод).',
  });
  return part({
    id: roofHatchId(key),
    title: key === 'cab' ? 'Вентиляционный люк кабины' : `Вентиляционный люк салона ${key}`,
    system: 'roof',
    layer: 'roof',
    purpose:
      'Потолочный люк для естественной вентиляции: открывается рукой, крышка поднимается рычажным механизмом.',
    specs: [
      key === 'cab' ? 'roof.hatch-cab-from-front' : `roof.hatch-${key}-from-front`,
      'roof.hatch-length',
      'roof.hatch-width',
      'roof.hatch-count',
    ],
    fidelity: 'reconstruction',
    fidelityNote:
      'Число люков и места выведены по рис. 1 и 21 (четыре проёма в тексте, пять люков на рисунке), размеры проёма и ход крышки оценены.',
    sources: [book(17), book(30, '21'), book(31, '22')],
    joints: [lid],
  });
}

function floorLift(): readonly [number, number] {
  return [0, v('hatch.floor-lid-lift') / 1000];
}

function lidJoint(prefix: string, record: HatchRecord, floor: boolean): Joint {
  if (floor) {
    return joint({
      id: `${prefix}/lid`,
      kind: 'prismatic',
      axis: [0, 1, 0],
      range: floorLift(),
      unit: 'm',
      fidelity: 'reconstruction',
      src: book(19, '8', 'крышка на винтах заподлицо с настилом'),
      note: 'Крышка снимается вверх; ход оценён.',
    });
  }
  return joint({
    id: `${prefix}/lid`,
    kind: 'revolute',
    axis: [1, 0, 0],
    pivot: [record.x, v('body.edge-side-hatches') + record.width, record.z],
    range: [-rad(v('hatch.side-lid-open-angle')), 0],
    unit: 'rad',
    fidelity: 'reconstruction',
    src: book(14, '4, 5', 'крышка на петлях, рычажный фиксатор в открытом положении'),
    note: 'Петли по верхней кромке, крышка откидывается наружу и вверх; угол оценён.',
  });
}

function hatchPart(record: HatchRecord, floor: boolean): CatalogPart {
  const id = `body.${floor ? 'floor' : 'side'}-hatch-${record.key}`;
  return part({
    id,
    title: record.title,
    system: 'body',
    layer: floor ? 'floor' : 'skin',
    purpose: floor
      ? 'Люк в полу салона для осмотра оборудования под ним; крышка закрыта винтами. В вехе К стоит закрытым.'
      : 'Бортовой люк в нижней части боковины для доступа к оборудованию; крышка держится рычажным фиксатором. В вехе К стоит закрытым.',
    fidelity: 'reconstruction',
    fidelityNote:
      'Место и размер оценены по рис. 1 и 6; какое оборудование за каким люком стоит, книга не говорит (вывод).',
    sources: [floor ? book(18, '6') : book(14, '4, 5'), ref('book', undefined, '1')],
    joints: [lidJoint(id, record, floor)],
  });
}

export const bodyHatches: readonly CatalogPart[] = [
  ...ROOF_HATCH_KEYS.map(roofHatchPart),
  ...sideHatches.map((record) => hatchPart(record, false)),
  ...floorHatches.map((record) => hatchPart(record, true)),
];
