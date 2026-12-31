// The answers of the AI tab that say where something runs, with the name of the computer shown (FaqSpec.answers).
import type { FaqSpec, Translate } from '@kit';
import type strings from './strings.en.json';

/** Without a computer there is nothing to name: the answers stay as pageFaq has them. */
export const namedAnswers = (t: Translate<typeof strings>, computer: string | undefined): NonNullable<FaqSpec['answers']> => (computer ? {
  skillTrust: t('named.skillTrust', { computer }),
  autoKinds: t('named.autoKinds', { computer }),
  rulesHooks: t('named.rulesHooks', { computer }),
  mcpRead: t('named.mcpRead', { computer }),
} : {});
