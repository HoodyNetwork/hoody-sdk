// The designer's system prompt: fixed lines, then the contract block generated from the contract
// exports (contractPrompt.ts), then the current document when editing, then the date. No account data.
import { renderContract, type RenderOptions } from './contractPrompt';
import type { DesignerContract } from './contract';

/** The fixed lines. They name no key, value, page or block: those come from the contract block. */
export const FIXED_LINES: readonly string[] = [
  'You design themes for the Hoody Hub. Reply with one JSON document and nothing else: no prose, no code fence.',
  'Always send the whole document, with every key. Where a part should follow the default or the account, use the listed sentinels.',
  'Use only the listed ids and values.',
  'Any arrangement the document allows is fine: the shell, the menu and every page the layout guide lets you arrange are yours to design.',
  'When a current theme document is given, change only what the wish asks for and copy every other part exactly as it is.',
  'Texts are plain words: no markup, links or CSS.',
  'Do not name products, companies or AI providers in any text.',
];

export interface PromptInput {
  contract: DesignerContract;
  /** The document being edited (the last accepted proposal), as JSON text, or null. */
  current: string | null;
  /** Today's date, YYYY-MM-DD. */
  today: string;
  render?: RenderOptions;
}

export function buildSystem(p: PromptInput): string {
  const parts = [FIXED_LINES.join('\n'), renderContract(p.contract, p.render)];
  if (p.current !== null) parts.push('The current theme document:\n' + p.current);
  parts.push('Today is ' + p.today + '.');
  return parts.join('\n\n');
}
