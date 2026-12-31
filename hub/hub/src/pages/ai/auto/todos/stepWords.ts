// What a TODO's waiting step is, in words: one sentence for each kind the agent names, one general sentence for a kind this Hub has no
// words for, and the agent's own facts about it, first among them why it needs a yes. The reason is marked as on an approval card.
import { commerceRules } from '@core';
import { asLine, useStrings, type Fact } from '@kit';
import type { WaitingStep } from './logic';
import strings from './Step.strings.en.json';

const KINDS = ['buy', 'mail', 'share', 'dns', 'delete_computer', 'opens', 'lifts_block'] as const;
type Kind = (typeof KINDS)[number];
const known = (k: string): k is Kind => (KINDS as readonly string[]).includes(k);

export interface StepWords {
  /** What the step does, as the row's title: its first kind. */
  title: (s: WaitingStep) => string;
  /** What else it does, the agent's reason, what a purchase may cost at most, then the agent's other facts in its order. */
  facts: (s: WaitingStep) => Fact[];
  ended: (reason: NonNullable<WaitingStep['ended']>) => string;
  command: string;
  approve: string;
  /** `effect`: all it does and may cost, and that a yes runs it now. */
  confirm: { title: string; effect: (s: WaitingStep) => string; yes: string };
  done: string;
}

export function useStepWords(): StepWords {
  const t = useStrings(strings);
  const label = (name: string): string => {
    if (name === 'Why') return t('f.why');
    if (name === 'Later') return t('f.later');
    // An id as the name: the value says what it belongs to, and the command below holds it whole.
    return /^[0-9a-f]{24}$/i.test(name) ? t('f.about') : asLine(name, 80).text;
  };
  const sentences = (s: WaitingStep): string[] => {
    const said = s.kinds.filter(known).map((k) => t(`kind.${k}`));
    // A kind without words is never left out silently: the general sentence stands beside the others.
    if (said.length < s.kinds.length || said.length === 0) said.push(t('kind.other'));
    return said;
  };
  const price = (s: WaitingStep): string | null =>
    s.maxCents !== undefined ? t('price.max', { price: commerceRules.centsText(s.maxCents) }) : s.kinds.includes('buy') ? t('price.unknown') : null;
  return {
    title: (s) => sentences(s)[0]!,
    facts: (s) => {
      const line = (f: WaitingStep['facts'][number]): Fact => ({ label: label(f.name), value: `${f.name === 'Why' ? '⚠ ' : ''}${asLine(f.value, 600).text}`, wide: true });
      const cost = price(s);
      return [
        ...sentences(s).slice(1).map((value): Fact => ({ label: t('f.also'), value, wide: true })),
        ...s.facts.filter((f) => f.name === 'Why').map(line),
        ...(cost ? [{ label: t('f.price'), value: cost, wide: true }] : []),
        ...s.facts.filter((f) => f.name !== 'Why').map(line),
      ];
    },
    ended: (reason) => t(`ended.${reason}`),
    command: t('command'),
    approve: t('approve'),
    confirm: { title: t('confirm.title'), effect: (s) => [...sentences(s), price(s), t('confirm.effect')].filter(Boolean).join(' '), yes: t('confirm.yes') },
    done: t('done'),
  };
}
