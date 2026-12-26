/**
 * A ready-made Bot as the package's folder bot-templates/ stores it, and how it becomes whole. For the subpath entry
 * `hoody-sdk/bot-templates` (reads the folder) and for the CLI (carries the files inside). Browser-safe. Maintained in lib/.
 */
import type { BotTemplate } from './bot-templates-core.js';

/** One file bot-templates/<slug>.json: a program that several Bots use is named there, its text is in shared.json. */
export type PackedBotTemplate = Omit<BotTemplate, 'files'> & { files: Record<string, string | { shared: string }> };

export function wholeBotTemplate(packed: PackedBotTemplate, shared: Record<string, string>): BotTemplate {
  const files: Record<string, string> = {};
  for (const [name, text] of Object.entries(packed.files)) {
    const whole = typeof text === 'string' ? text : shared[text.shared];
    if (whole === undefined) throw new Error(`The file ${name} of ${packed.template} is missing in the package hoody-sdk.`);
    files[name] = whole;
  }
  return { ...packed, files };
}
