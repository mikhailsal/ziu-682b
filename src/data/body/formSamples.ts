// Which sample goes on which comparison sheet of the stage «форма кузова» (plan, section 7.6;
// features of the stage in docs/acceptance.md, photographs in docs/research/04, sections 9 and 13).
// File names only: the drawing and the photographs are other people's pixels and stay on the
// owner's machine; npm run shots -- --compare copies them for the run and never into the repository.

/** The sheets of the stage: four views of the drawing, the left side, the roof, two three-quarters. */
export const FORM_SHEET_IDS = [
  'side-right',
  'front',
  'rear',
  'plan',
  'left',
  'top',
  'front-right',
  'rear-left',
] as const;
export type FormSheetId = (typeof FORM_SHEET_IDS)[number];

/** The mark on every sheet with a photograph of the museum machine № 4409 (plan, section 7.6). */
export const REBUILT_4409_NOTE = 'перестроена в 2008–2009 годах, облик ранней 682Б';
/** The mark of a sheet whose feature rests on one machine only. */
export const ONE_SAMPLE_NOTE = 'один образец';

/** A photograph: a file of the owner's reference set and what it shows. */
export interface FormSample {
  readonly file: string;
  readonly machine: string;
  readonly shows: string;
  readonly note?: string;
}

export interface FormSheet {
  readonly id: FormSheetId;
  readonly title: string;
  /** drawing: model, drawing and overlay; photos: the model view next to photographs. */
  readonly kind: 'drawing' | 'photos';
  readonly samples: readonly FormSample[];
}

const rebuilt = { note: REBUILT_4409_NOTE } as const;

const drawingSheet = (id: FormSheetId, title: string): FormSheet => ({
  id,
  title,
  kind: 'drawing',
  samples: [],
});

export const formSheets: readonly FormSheet[] = [
  drawingSheet('side-right', 'Вид справа по чертежу'),
  drawingSheet('front', 'Вид спереди по чертежу'),
  drawingSheet('rear', 'Вид сзади по чертежу'),
  drawingSheet('plan', 'План салона по чертежу: горизонтальный разрез'),
  {
    id: 'left',
    title: 'Левый борт',
    kind: 'photos',
    samples: [
      {
        file: '2125196.jpg',
        machine: 'Санкт-Петербург, № 4409',
        shows: 'левый борт почти в ортогональной проекции',
        ...rebuilt,
      },
      {
        file: '1996625.jpg',
        machine: 'Одесса, № 487, 1973',
        shows: 'левый борт издали, слегка спереди, почти в ортогональной проекции',
      },
      {
        file: '1236372.jpg',
        machine: 'Челябинск, № 408, 1974',
        shows: 'спереди слева: левый борт целиком, линия крыши, подъём юбки к заду',
      },
    ],
  },
  {
    id: 'top',
    title: 'Крыша сверху',
    kind: 'photos',
    samples: [
      {
        file: '837876.jpg',
        machine: 'Краснодар, № 257, 1974',
        shows: 'сверху спереди: передняя часть крыши, свод, скругления углов',
      },
      {
        file: '874727.jpg',
        machine: 'Москва, № 4269, 1974',
        shows: 'сверху сзади: задняя часть крыши, задние углы',
      },
      {
        file: '441163.jpg',
        machine: 'Санкт-Петербург, № 4409',
        shows: 'сверху спереди слева: крыша целиком',
        ...rebuilt,
      },
    ],
  },
  {
    id: 'front-right',
    title: 'Спереди справа, в три четверти',
    kind: 'photos',
    samples: [
      {
        file: '631787.jpg',
        machine: 'Казань, № 409, 1973',
        shows: 'спереди справа, вся машина',
      },
      {
        file: '1408715.jpg',
        machine: 'Москва, № 4004, 1975',
        shows: 'спереди справа, вся машина, неперестроенная поздняя',
      },
      {
        file: '640494.jpg',
        machine: 'Москва, № 4186, 1973',
        shows: 'спереди справа, близко: лобовая часть и её углы',
      },
    ],
  },
  {
    id: 'rear-left',
    title: 'Сзади слева, в три четверти',
    kind: 'photos',
    samples: [
      {
        file: '964610.jpg',
        machine: 'Санкт-Петербург, № 4409',
        shows: 'сзади слева: плоский торец, подъём юбки, левый борт',
        ...rebuilt,
      },
      {
        file: '1464103.jpg',
        machine: 'Петрозаводск, № 87, 1973',
        shows: 'сзади почти по оси: свод крыши, скругления верхних углов, наклон верхней части',
      },
      {
        file: '901553.jpg',
        machine: 'Житомир, № 54, 1974',
        shows: 'задний левый угол близко: скругление угла, задняя панель',
      },
    ],
  },
];

export function formSheet(id: FormSheetId): FormSheet {
  const sheet = formSheets.find((item) => item.id === id);
  if (sheet === undefined) throw new Error(`no comparison sheet ${id}`);
  return sheet;
}
