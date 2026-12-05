// Open questions found while the data of task К.2 were written. The earlier files of questions are
// owned by the research streams; these are added by the data task and merged in `openQuestions.ts`.
import type { OpenQuestion } from './questions/openQuestion';

const source = '01-kuzov-komponovka-dveri.md';

export const questionsK2: readonly OpenQuestion[] = [
  {
    id: 'k2-roof-hatch-count',
    source,
    sourceRef: 'выписка, п. 7; книга, с. 17, 31, рис. 21',
    node: 'люки крыши',
    parameters: ['число люков крыши', 'место люка кабины'],
    status: 'inference',
    question:
      'Правда ли, что четыре проёма текста это люки салона, а пятый люк рис. 21 стоит над кабиной, и подтверждают ли это снимки машин 1974-1975 годов?',
  },
  {
    id: 'k2-seat-layout',
    source,
    sourceRef: 'выписка, п. 4.3; книга, с. 19, рис. 10',
    node: 'сиденья',
    parameters: ['состав сидений', 'число мест 30 и 32'],
    status: 'uncertain',
    question:
      'Текст называет 13 двухместных и 4 одноместных сиденья на 30 мест, а рис. 10 показывает 15 длинных блоков и 2 одноместных. Чему верить и какова планировка на самом деле?',
  },
  {
    id: 'k2-side-hatches',
    source,
    sourceRef: 'выписка, п. 3.2; рис. 1, 4, 5',
    node: 'бортовые люки',
    parameters: [
      'число и места люков правого борта',
      'люки левого борта',
      'соответствие люк-агрегат',
    ],
    status: 'uncertain',
    question:
      'Где стоят бортовые люки правого борта, есть ли они на левом и какой агрегат стоит за каждым? Книга называет только люки батарей и инструментального ящика.',
  },
  {
    id: 'k2-floor-hatch-places',
    source,
    sourceRef: 'выписка, п. 3.2; рис. 6',
    node: 'люки пола',
    parameters: ['продольные координаты и размеры люков пола'],
    status: 'inference',
    question:
      'Каковы размеры и продольные места люков пола, если рис. 6 даёт только нумерацию и порядок?',
  },
  {
    id: 'k2-door-kinematics',
    source,
    sourceRef: 'выписка, п. 3.4; рис. 14, 17',
    node: 'пассажирские двери',
    parameters: ['угол поворота створок', 'кромка, у которой сидит пара передней двери'],
    status: 'inference',
    question:
      'Какой угол имеет открытая створка и у какой кромки проёма складывается пара передней двери? Источники называют ход тяг, а не углы.',
  },
  {
    id: 'k2-cab-layout',
    source: '05-apparaty-kabina-upravlenie.md',
    sourceRef: 'выписка 05, разделы 2 и 3; рис. A_70',
    node: 'кабина',
    parameters: ['координаты рулевого колеса, педалей, панели приборов и перегородки'],
    status: 'uncertain',
    question:
      'Где по длине и ширине стоят рулевое колесо, педали, панель приборов и перегородка кабины? Координат нет ни в книге, ни на чертеже.',
  },
  {
    id: 'k2-pole-geometry',
    source: '05-apparaty-kabina-upravlenie.md',
    sourceRef: 'выписка 05, п. 5.1; книга, с. 113-117',
    node: 'токоприёмники',
    parameters: ['место оснований на постаменте', 'длина штанги', 'угол подъёма'],
    status: 'uncertain',
    question:
      'Где стоят основания токоприёмников на крыше и какова длина штанги, если книга длину не называет?',
  },
];
