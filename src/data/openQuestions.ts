import { questionLinks } from './questionLinks';
import { questionsK2 } from './questionsK2';
import { bodyOpenQuestions } from './questions/body';
import { cabOpenQuestions } from './questions/cab';
import { chassisOpenQuestions } from './questions/chassis';
import { formOpenQuestions } from './questions/form';
import { frontOpenQuestions } from './questions/front';
import type { OpenQuestion } from './questions/openQuestion';
import { photoOpenQuestions } from './questions/photos';
import { tractionOpenQuestions } from './questions/traction';

export type { OpenQuestion, OpenQuestionLinks, OpenQuestionStatus } from './questions/openQuestion';

const written: readonly OpenQuestion[] = [
  ...bodyOpenQuestions,
  ...chassisOpenQuestions,
  ...tractionOpenQuestions,
  ...photoOpenQuestions,
  ...cabOpenQuestions,
  ...questionsK2,
  ...formOpenQuestions,
  ...frontOpenQuestions,
];

/** Every open question; the links to parameters and records are added from `questionLinks.ts`. */
export const openQuestions: readonly OpenQuestion[] = written.map((question) => {
  const links = questionLinks[question.id];
  return links === undefined ? question : { ...question, links };
});
