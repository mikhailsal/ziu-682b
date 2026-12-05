// Outer forms of axles and wheels, which stand from milestone К (plan, section 13, milestone К).
// The inner structure of the axles comes in milestones 3 and 4.
import { book, drawing, ref } from '../../params/refs';
import { part } from '../build';

export const chassisParts = [
  part({
    id: 'chassis.rear-axle',
    title: 'Ведущий мост, наружная форма',
    system: 'chassis',
    layer: 'chassis',
    purpose: 'Задний ведущий мост со сдвоенными колёсами; наружные формы видны снизу.',
    specs: ['body.rear-overhang', 'body.track-rear'],
    fidelity: 'reconstruction',
    fidelityNote: 'Ось и колея по чертежу, форма картера условная (вопрос photo-rear-axle-figure).',
    sources: [book(6, '1'), drawing()],
  }),
  part({
    id: 'chassis.front-axle',
    title: 'Передний мост, наружная форма',
    system: 'chassis',
    layer: 'chassis',
    purpose: 'Балка управляемого моста с поворотными кулаками; наружные формы видны снизу.',
    specs: ['body.wheelbase', 'body.track-front'],
    fidelity: 'reconstruction',
    fidelityNote: 'Ось и колея по чертежу, форма условная.',
    sources: [book(6, '1'), drawing()],
  }),
  part({
    id: 'chassis.wheels',
    title: 'Колёса и шины',
    system: 'chassis',
    layer: 'chassis',
    purpose: 'Шесть колёс: два управляемых впереди и сдвоенные сзади.',
    specs: ['body.track-front', 'body.track-rear'],
    fidelity: 'reconstruction',
    fidelityNote:
      'Размер шины и рисунок протектора в извлечённых данных не названы, радиус принят по виду.',
    sources: [book(6, '1'), ref('photos', undefined, undefined, 'снимки машин')],
    instances: 6,
  }),
];
