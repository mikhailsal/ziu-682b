// The register of sources (plan, section 2). Every number and every part points here.

export type SourceId = 'book' | 'eltroll' | 'drawing' | 'photos' | 'web' | 'course';

export interface Source {
  readonly id: SourceId;
  /** The designation used in the plan and in the interface: [К], [Э], [Ч], [Ф], [В], [У]. */
  readonly label: string;
  readonly title: string;
  readonly role: string;
  /** A primary source wins over every other one where they disagree. */
  readonly primary: boolean;
}

export const sources: Readonly<Record<SourceId, Source>> = {
  book: {
    id: 'book',
    label: '[К]',
    title:
      'Вишник Г. В., Шабалин В. И., Осипов И. Г., Березин В. М., Пидяш Н. Г., Дементиевский А. Н. ' +
      'Троллейбус пассажирский ЗиУ-682Б. М.: Транспорт, 1977. 208 с., 159 ил., 10 табл.',
    role: 'Первоисточник: приоритет при любом расхождении',
    primary: true,
  },
  eltroll: {
    id: 'eltroll',
    label: '[Э]',
    title: 'Раздел «Троллейбус ЗиУ-682Б (ЗиУ-9Б)» сайта eltroll2.ru',
    role: 'Вторичный: пересказ книги с цветными плакатами и чертежами узлов',
    primary: false,
  },
  drawing: {
    id: 'drawing',
    label: '[Ч]',
    title: 'Габаритный чертёж ЗиУ-9Б (автор Ермак, 2009), опубликован на eltroll2.ru',
    role: 'Вторичный: единственный найденный чертёж с размерной сеткой и очертаниями кузова',
    primary: false,
  },
  photos: {
    id: 'photos',
    label: '[Ф]',
    title: 'Фотографии машин 1972–1976 годов выпуска с transphoto.org',
    role: 'Облик, окраска, детали кузова, салона и кабины; служат образцом, на сайт не попадают',
    primary: false,
  },
  web: {
    id: 'web',
    label: '[В]',
    title: 'Вики-статьи, справочные страницы и форум transphoto.org',
    role: 'История модификаций и датированные изменения',
    primary: false,
  },
  course: {
    id: 'course',
    label: '[У]',
    title: 'Конспект учебного курса водителей по ЗиУ-9Б, год и автор неизвестны',
    role: 'Вторичный: подписи приборов и выключателей кабины, которых нет в книге',
    primary: false,
  },
};

/** Where in a source a number or a shape was read. */
export interface SourceRef {
  readonly source: SourceId;
  readonly page?: number;
  readonly figure?: string;
  readonly note?: string;
}

/** A reference as the interface prints it: «[К] с. 7, рис. 1». */
export function formatSourceRef(ref: SourceRef): string {
  const parts = [sources[ref.source].label];
  const where = [
    ref.page === undefined ? undefined : `с. ${String(ref.page)}`,
    ref.figure === undefined ? undefined : `рис. ${ref.figure}`,
  ].filter((part) => part !== undefined);
  if (where.length > 0) parts.push(where.join(', '));
  return parts.join(' ');
}
