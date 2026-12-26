// useChoices: what a person does with a question that takes only its own choices (a workflow's Accept, Modify, Reject), shared by
// the web card and the terminal card. A choice is picked and then sent with Send answer, as in every other question, exactly as the
// agent wrote it. A choice that asks for the person's words (`input`) shows a field while it is picked and is sent with them. The
// words stay with their choice: they never go with another one, and they are still there when it is picked again.
import { useGateDraft } from './gateDraft';
import type { GateChoiceView } from './GateCard';
import type { Answer } from './source';

export interface Choices {
  /** The picked choice's radio value (choiceValue), or undefined. */
  value: string | undefined;
  pick: (v: string) => void;
  text: string;
  setText: (v: string) => void;
  /** What Send answer sends; null while nothing is picked or the words are missing. */
  answer: Answer | null;
}

/** A choice's radio value is its place: two choices may have the same title. */
export const choiceValue = (i: number): string => `c${i}`;

export function useChoices(choices: readonly GateChoiceView[]): Choices {
  const [value, pick] = useGateDraft<string | undefined>('choice', undefined);
  const [words, setWords] = useGateDraft<ReadonlyMap<string, string>>('choiceWords', new Map());
  const c = choices.find((_, i) => choiceValue(i) === value);
  const text = value === undefined ? '' : words.get(value) ?? '';
  const said = text.trim();
  return {
    value, pick, text,
    setText: (v) => { if (value !== undefined) setWords((m) => new Map(m).set(value, v)); },
    answer: !c ? null : !c.input ? { choice: c.title } : said ? { choice: c.title, text: said } : null,
  };
}
