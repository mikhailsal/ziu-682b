import { bodyOpenQuestions } from './questions/body';
import { cabOpenQuestions } from './questions/cab';
import { chassisOpenQuestions } from './questions/chassis';
import type { OpenQuestion } from './questions/openQuestion';
import { photoOpenQuestions } from './questions/photos';
import { tractionOpenQuestions } from './questions/traction';

export type { OpenQuestion, OpenQuestionStatus } from './questions/openQuestion';

export const openQuestions: readonly OpenQuestion[] = [
  ...bodyOpenQuestions,
  ...chassisOpenQuestions,
  ...tractionOpenQuestions,
  ...photoOpenQuestions,
  ...cabOpenQuestions,
];
