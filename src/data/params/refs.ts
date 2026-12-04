// Short constructors of source references and parameter entries used by the data files.
import type { Param } from '../core/quantity';
import type { SourceId, SourceRef } from '../core/sources';

export function ref(source: SourceId, page?: number, figure?: string, note?: string): SourceRef {
  return {
    source,
    ...(page === undefined ? {} : { page }),
    ...(figure === undefined ? {} : { figure }),
    ...(note === undefined ? {} : { note }),
  };
}

/** The book [К]: a page and, where the number is read from a figure, the figure. */
export function book(page: number, figure?: string, ...notes: string[]): SourceRef {
  return ref('book', page, figure, notes.length === 0 ? undefined : notes.join('; '));
}

/** The dimensioned drawing [Ч] (file A_10 of the eltroll2 mirror). */
export function drawing(note?: string): SourceRef {
  return ref('drawing', undefined, 'A_10', note);
}

/** What a dimension parameter describes: the dimension autotest of the model groups by it. */
export type DimensionSubject = 'body' | 'saloon' | 'cab';

/** A parameter together with its place in the list of dimension parameters, if it has one. */
export interface ParamEntry {
  readonly param: Param;
  readonly subject?: DimensionSubject;
  /** Whether the dimension can be measured on the built geometry (the autotest requires it). */
  readonly measurable?: boolean;
}

/** A dimension of the body, the saloon or the cab. */
export function dim(subject: DimensionSubject, measurable: boolean, param: Param): ParamEntry {
  return { param, subject, measurable };
}

/** A parameter that is not a dimension of the three subjects. */
export function plain(param: Param): ParamEntry {
  return { param };
}
