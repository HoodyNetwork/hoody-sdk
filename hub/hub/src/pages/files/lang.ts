// Which colours a text preview gets: the kit CodeBlock language for the file's name, or, for a file without an extension,
// the one its text leaves no doubt about (a script's first line, `<?xml`, whole JSON). Everything else stays plain.
// Both are the kit's (kit/data/codeLang.ts), the ones Ask's code blocks use too. A text too long for colours still names
// its language: the CodeBlock then shows it plain and says why.
import { type ColouredLang, codeLangOfPath, codeLangOfText } from '@kit';

/** The kit CodeBlock language for a preview of `name` showing `text`; undefined = plain. */
export function previewLang(name: string, text: string): ColouredLang | undefined {
  return codeLangOfPath(name) ?? (/^[^.]+$/.test(name) ? codeLangOfText(text) : undefined);
}
