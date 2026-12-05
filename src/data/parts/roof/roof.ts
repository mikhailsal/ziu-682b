// Roof equipment: pantographs with joints, pole catchers, radio reactors, wiring (task К.7). Only outer
// forms; the pole length is not given by the book (open question cab-pantograph-rod-length).
import { book, ref } from '../../params/refs';
import type { Joint } from '../part';
import { joint, part, rad } from '../build';

const PEDESTAL_X = 2800;
const POLE_Z = 300;
const PEDESTAL_Y = 2800;
const SRC = book(
  113,
  undefined,
  'токоприёмник РТ-6И: поворот корпуса 110 градусов в обе стороны, также с. 170',
);
const NOTE =
  'Основание на постаменте: место и угол подъёма оценены; длина штанги в книге не названа. Нулевая поза это штанга, опущенная на корму.';

function poleJoints(side: 'left' | 'right'): readonly Joint[] {
  const z = side === 'left' ? -POLE_Z : POLE_Z;
  const id = `roof.pole-${side}`;
  return [
    joint({
      id: `${id}/yaw`,
      kind: 'revolute',
      axis: [0, 1, 0],
      pivot: [PEDESTAL_X, PEDESTAL_Y, z],
      range: [-rad(110), rad(110)],
      unit: 'rad',
      fidelity: 'reconstruction',
      src: SRC,
      note: NOTE,
    }),
    joint({
      id: `${id}/pitch`,
      parent: `${id}/yaw`,
      kind: 'revolute',
      axis: [0, 0, -1],
      pivot: [PEDESTAL_X, PEDESTAL_Y, z],
      range: [0, rad(50)],
      unit: 'rad',
      fidelity: 'reconstruction',
      src: SRC,
      note: NOTE,
    }),
  ];
}

const POLE =
  'Штанга токоприёмника РТ-6И с головкой ГТ-14А: прижимает угольную вставку к контактному проводу.';

export const roofParts = [
  part({
    id: 'roof.pole-left',
    title: 'Штанга токоприёмника, левая',
    designation: 'РТ-6И',
    system: 'roof',
    layer: 'roof',
    purpose: POLE,
    principle: [
      'Две пружины основания поднимают штангу и прижимают головку к проводу.',
      'Основание поворачивается в обе стороны, так что штанга следует за проводом.',
    ],
    fidelity: 'reconstruction',
    fidelityNote:
      'Наружная форма по снимкам и чертежу, длина штанги оценена; внутреннее устройство основания в вехе 2.',
    sources: [SRC, book(6, '1')],
    joints: poleJoints('left'),
  }),
  part({
    id: 'roof.pole-right',
    title: 'Штанга токоприёмника, правая',
    designation: 'РТ-6И',
    system: 'roof',
    layer: 'roof',
    purpose: POLE,
    principle: [
      'Две пружины основания поднимают штангу и прижимают головку к проводу.',
      'Основание поворачивается в обе стороны, так что штанга следует за проводом.',
    ],
    fidelity: 'reconstruction',
    fidelityNote:
      'Наружная форма по снимкам и чертежу, длина штанги оценена; внутреннее устройство основания в вехе 2.',
    sources: [SRC, book(6, '1')],
    joints: poleJoints('right'),
  }),
  part({
    id: 'roof.pedestal',
    title: 'Постамент и радиореакторы',
    system: 'roof',
    layer: 'covers',
    purpose:
      'Кожух на крыше с основаниями токоприёмников; под ним радиореакторы, подавляющие помехи.',
    specs: ['body.height-roof-pedestal'],
    fidelity: 'reconstruction',
    fidelityNote: 'Высота по чертежу, смысл размера выведен; форма и место оценены по снимкам.',
    sources: [book(6, '1'), ref('photos', undefined, undefined, 'снимки крыши')],
  }),
  part({
    id: 'roof.pole-catchers',
    title: 'Штангоуловители',
    system: 'roof',
    layer: 'equipment',
    purpose: 'Механизмы у оснований токоприёмников: при сходе штанги тянут её вниз за канат.',
    fidelity: 'reconstruction',
    fidelityNote:
      'Место установки у основания по с. 149-155, внешняя форма оценена; внутреннее устройство в вехе 2.',
    sources: [book(149), book(151)],
    instances: 2,
  }),
  part({
    id: 'roof.rope-guard',
    title: 'Ограждение хода канатов',
    system: 'roof',
    layer: 'roof',
    purpose: 'Трубчатое ограждение вдоль крыши, по которому идут канаты штангоуловителей.',
    specs: ['roof.ladder-pipe-diameter'],
    fidelity: 'photo',
    fidelityNote: 'Форма оценена по снимкам.',
    sources: [book(27), ref('photos', undefined, undefined, 'снимки крыши')],
  }),
  part({
    id: 'roof.hv-cables',
    title: 'Высоковольтные кабели крыши',
    system: 'roof',
    layer: 'equipment',
    purpose:
      'Кабели от токоприёмников вдоль правого борта к коробке ввода на переднем левом листе крыши.',
    fidelity: 'reconstruction',
    fidelityNote: 'Путь кабелей по описанию, сечение и крепления условные.',
    sources: [book(17)],
  }),
];
