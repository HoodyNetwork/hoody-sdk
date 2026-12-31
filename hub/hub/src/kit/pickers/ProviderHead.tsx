// What a window for connecting one provider says of it: its name, one line of what it gives, and, for a plan that runs in its
// maker's own program, a (?) that says which program and who signs in. The makers' marks stay on the choices and lists.
import { HelpPop } from '../calm/HelpPop';
import { useStrings } from '../strings';
import strings from './ProviderHead.strings.en.json';

/** The makers' own pages about their program in other products: linked, never paraphrased. */
const TERMS = { anthropic: 'https://code.claude.com/docs/en/legal-and-compliance', google: 'https://antigravity.google/terms' } as const;
const KNOWN = ['anthropic', 'google', 'openai'] as const;
type Known = (typeof KNOWN)[number];
const known = (id: string): Known | null => KNOWN.find((k) => k === id) ?? null;

/** The (?) of a provider whose plan runs in a program of its maker's; null for every other. */
export function ProviderHelp({ id, computer }: { id: string; computer: string }) {
  const t = useStrings(strings);
  if (id !== 'anthropic' && id !== 'google') return null;
  return (
    <HelpPop label={t(`about.${id}`)} title={t(`about.${id}`)} more={{ label: t('more'), links: [{ href: TERMS[id], name: t(`terms.${id}`) }] }}>
      {t(`runs.${id}`, { computer })}
    </HelpPop>
  );
}

/** The words of the head: "Connect Claude" and what it gives. */
export function useProviderHead(id: string, label: string): { name: string; title: string; why: string } {
  const t = useStrings(strings);
  const k = known(id);
  const name = k ? t(`name.${k}`) : label;
  return { name, title: t('title', { provider: name }), why: k ? t(`gives.${k}`) : t('gives.other', { provider: name }) };
}
