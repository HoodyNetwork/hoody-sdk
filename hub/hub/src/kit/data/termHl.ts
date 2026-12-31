// The terminal's colour for each kind of the highlighter (highlight.ts), shared by its CodeBlock and its read-only CodeEditor.
import type { HlKind } from './highlightLex';

export const HL_COLOUR = { kw: 'blueText', str: 'ok', num: 'warn', lit: 'warn', com: 'faint', key: 'blueText', fn: 'ink', meta: 'muted', ins: 'ok', del: 'danger', punct: 'ink', text: 'ink' } as const satisfies Record<HlKind, string>;
