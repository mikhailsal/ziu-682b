// Exterior details that changed during the years of production are separate parts built from their
// own parameters (plan, section 3.1): wheel arches, headlamp recesses, bumpers, reflectors, ladder.
import { book, drawing, ref } from '../../params/refs';
import { part } from '../build';

const PHOTOS = ref('photos', undefined, undefined, 'снимки машин 1973-1976 годов');
const FORUM = ref('web', undefined, undefined, 'форум transphoto.org, тема 1257 (один автор)');

export const bodyExterior = [
  part({
    id: 'body.bumper-front',
    title: 'Передний бампер',
    system: 'body',
    layer: 'skin',
    purpose: 'Стальная накладка в нижней части лобовой стенки, защищает кузов при лёгком ударе.',
    specs: ['body.bumper-sheet', 'body.clearance-front-bumper'],
    fidelity: 'drawing',
    fidelityNote: 'Лист и профиль по книге; подпись просвета на виде спереди не раскрыта.',
    sources: [book(27), book(6, '1')],
  }),
  part({
    id: 'body.bumper-rear',
    title: 'Задний бампер',
    system: 'body',
    layer: 'skin',
    purpose: 'Стальная накладка в нижней части задней стенки.',
    specs: ['body.bumper-sheet', 'body.clearance-rear-bumper', 'body.rear-bumper-offset'],
    fidelity: 'drawing',
    fidelityNote: 'Лист по книге; размер 585 мм у заднего торца не подписан.',
    sources: [book(27), book(6, '1')],
  }),
  part({
    id: 'body.mirrors',
    title: 'Наружные зеркала заднего вида',
    system: 'body',
    layer: 'equipment',
    purpose: 'Два зеркала на кронштейнах у кабины; ширина по ним больше габаритной ширины кузова.',
    specs: ['body.width-mirrors'],
    fidelity: 'photo',
    fidelityNote: 'Размер по виду спереди, форма оценена по снимкам.',
    sources: [book(6, '1'), PHOTOS],
    instances: 2,
  }),
  part({
    id: 'body.wheel-arches',
    title: 'Колёсные арки',
    system: 'body',
    layer: 'skin',
    purpose:
      'Вырезы боковин под колёса. Контур задан в данных кривой, поэтому его меняют, не трогая обшивку.',
    specs: ['body.track-front', 'body.track-rear'],
    fidelity: 'photo',
    fidelityNote: 'У машины образца арки круглые; контур снят с чертежа и снимков.',
    sources: [drawing(), PHOTOS, FORUM],
    instances: 4,
  }),
  part({
    id: 'body.headlamps',
    title: 'Фары',
    system: 'body',
    layer: 'equipment',
    purpose: 'Две фары в нишах лобовой стенки.',
    fidelity: 'photo',
    fidelityNote: 'Размер и форма оценены по снимкам; в книге чертежа нет.',
    sources: [PHOTOS, FORUM],
    instances: 2,
  }),
  part({
    id: 'body.marker-lamps',
    title: 'Габаритные и задние фонари',
    system: 'body',
    layer: 'equipment',
    purpose:
      'Фонари кузова: спереди подфарники с указателями поворота под фарами, габаритные огни у углов крыши и повторители поворота на бортах за углами; сзади красные фонари.',
    fidelity: 'photo',
    fidelityNote:
      'Расположение и размеры оценены по снимкам. Общее стекло и одна двухнитевая лампа под каждой фарой показаны на рис. 140.',
    sources: [PHOTOS, book(163), book(165, '140'), book(165, '142')],
  }),
  part({
    id: 'body.reflectors',
    title: 'Световозвращатели',
    system: 'body',
    layer: 'equipment',
    purpose: 'Красные отражатели: спереди над нижним молдингом и сзади.',
    fidelity: 'photo',
    fidelityNote: 'Один вторичный источник по срокам: передние сняты с сентября 1975 года.',
    sources: [FORUM, PHOTOS],
  }),
  part({
    id: 'body.route-indicators',
    title: 'Указатели маршрута',
    system: 'body',
    layer: 'equipment',
    purpose: 'Окна для номера и табличек маршрута: спереди, на правом борту и сзади.',
    fidelity: 'photo',
    fidelityNote: 'Положение и размер оценены по снимкам.',
    sources: [PHOTOS],
  }),
  part({
    id: 'body.rear-ladder',
    title: 'Лестница на крышу',
    system: 'body',
    layer: 'roof',
    purpose:
      'Лестница на задней стенке с ограждением и откидной площадкой для замены угольных вставок токоприёмников.',
    specs: ['roof.ladder-pipe-diameter', 'roof.ladder-pipe-wall'],
    fidelity: 'photo',
    fidelityNote: 'Диаметр трубы по книге, толщина стенки читается неуверенно, форма по снимкам.',
    sources: [book(27), PHOTOS],
    laterMods:
      'На машинах В задняя лестница складная (1978 год); здесь она неподвижная, с откидной площадкой.',
  }),
  part({
    id: 'roof.walkway',
    title: 'Диэлектрическая дорожка крыши',
    system: 'roof',
    layer: 'roof',
    purpose: 'Изолирующий настил по крыше, по которому ходят при обслуживании токоприёмников.',
    specs: ['roof.walkway-thickness'],
    fidelity: 'document',
    fidelityNote: 'Толщина по книге; ширина и расположение оценены по чертежу.',
    sources: [book(27), drawing()],
  }),
];
