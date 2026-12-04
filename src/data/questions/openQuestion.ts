export type OpenQuestionStatus = 'inference' | 'uncertain' | 'unseen';

/** Identifiers the question touches, added from `questionLinks.ts` so the checks can follow them. */
export interface OpenQuestionLinks {
  readonly params?: readonly string[];
  readonly parts?: readonly string[];
}

export interface OpenQuestion {
  readonly id: string;
  readonly source: string;
  readonly sourceRef: string;
  readonly node: string;
  readonly parameters: readonly string[];
  readonly status: OpenQuestionStatus;
  readonly question: string;
  readonly links?: OpenQuestionLinks;
}
