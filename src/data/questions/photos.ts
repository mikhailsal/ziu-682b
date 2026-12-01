import type { OpenQuestion } from './openQuestion';

const source = '04-web-photos-and-modifications.md';

export const photoOpenQuestions: readonly OpenQuestion[] = [
  {
    id: 'photo-original-cab',
    source,
    sourceRef: '§§8–9, фотографии кабины; книга, стр. 177 и 195',
    node: 'кабина',
    parameters: ['расположение и отделка органов управления'],
    status: 'unseen',
    question:
      'Как выглядела кабина позднего ЗиУ-682Б до перестройки? Сверить фотографию исходной машины с рисунками 145 и 159.',
  },
  {
    id: 'photo-roof-equipment',
    source,
    sourceRef: '§§8–9, фотографии крыши; книга, рис. 2 и 88',
    node: 'крыша и токоприёмники',
    parameters: ['расположение и облик оборудования на крыше'],
    status: 'unseen',
    question:
      'Какие детали крыши и крепления штанг видны на крупном снимке неперестроенного ЗиУ-682Б?',
  },
  {
    id: 'photo-open-compartments',
    source,
    sourceRef: '§§8–9, фотографии открытых отсеков; книга, рис. 6',
    node: 'подпольные отсеки и бортовые люки',
    parameters: ['расположение оборудования за люками'],
    status: 'unseen',
    question: 'Какие детали видны за открытыми бортовыми люками у машины в заводской компоновке?',
  },
  {
    id: 'photo-open-doors',
    source,
    sourceRef: '§§8–9, наружные виды дверей; книга, стр. 25, рис. 17',
    node: 'пассажирские двери',
    parameters: ['положение створок в открытом состоянии'],
    status: 'unseen',
    question:
      'Можно ли сверить наружный вид открытых створок и механизма по снимку именно ЗиУ-682Б?',
  },
  {
    id: 'photo-rear-production-details',
    source,
    sourceRef: '§§8–10, снимки задней части и перечень изменений',
    node: 'задняя часть кузова',
    parameters: ['расположение фонарей и световозвращателей по годам'],
    status: 'uncertain',
    question:
      'Какие задние фонари и световозвращатели подтверждены снимками машин 1972–1974 годов с известным годом выпуска?',
  },
  {
    id: 'photo-original-saloon',
    source,
    sourceRef: '§§8–9, фотографии салона; габаритный чертёж, план салона',
    node: 'салон',
    parameters: ['обстановка и отделка салона'],
    status: 'unseen',
    question: 'Какие детали салона можно подтвердить фотографией неперестроенной машины?',
  },
  {
    id: 'photo-wheel-arch-changes',
    source,
    sourceRef: '§10, хронология t=1257; снимки из §§7 и 9',
    node: 'колёсные арки',
    parameters: ['граница перехода от угловатых к круглым аркам'],
    status: 'uncertain',
    question:
      'Какие даты и заводские номера подтверждают переход на круглые арки независимо от сообщения на форуме?',
  },
  {
    id: 'photo-suspension-serials',
    source,
    sourceRef: '§10, хронология t=1257; книга, гл. III',
    node: 'подвеска',
    parameters: ['заводской номер перехода на изменённую подвеску'],
    status: 'uncertain',
    question:
      'Какие независимые источники подтверждают, с какого заводского номера изменилась подвеска?',
  },
  {
    id: 'photo-factory-livery',
    source,
    sourceRef: '§4, окраска и материалы; §§7 и 9, цветные фотографии',
    node: 'окраска кузова',
    parameters: ['заводские оттенки'],
    status: 'uncertain',
    question:
      'Есть ли заводской образец цвета или документация, по которым можно уточнить оттенки?',
  },
  {
    id: 'photo-rear-axle-figure',
    source,
    sourceRef: '§8, Troll_ZiU9_M6.php, ZIU9_M_491.jpg; книга, рис. 27–28',
    node: 'задний мост',
    parameters: ['геометрия заднего моста'],
    status: 'unseen',
    question:
      'Есть ли пригодный экземпляр недоступного рисунка или другой источник для сверки заднего моста?',
  },
];
