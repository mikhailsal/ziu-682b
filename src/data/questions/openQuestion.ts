export type OpenQuestionStatus = 'inference' | 'uncertain' | 'unseen';

export interface OpenQuestion {
  readonly id: string;
  readonly source: string;
  readonly sourceRef: string;
  readonly node: string;
  readonly parameters: readonly string[];
  readonly status: OpenQuestionStatus;
  readonly question: string;
}
