// The format matrix as data: for each capability row of the agent, what it answers to a designer call sent with
// response_format json_schema and json_object. "send" means the call goes to the model; "rejected" and "unsupported" both
// surface the same way, as a 400 unsupported_setting naming response_format, answered before the model is called.
import type { CallOutcome } from './loop';
import type { Format } from './result';

export type Cap = 'send' | 'rejected' | 'unsupported';
export interface FormatRow {
  row: string;
  /** An example spec the row matches. */
  spec: string;
  schema: Cap;
  object: Cap;
  /** The formats the designer sends, in order, until one is taken. */
  path: readonly Format[];
}

const S: readonly Format[] = ['json_schema'];
const SO: readonly Format[] = ['json_schema', 'json_object'];
const SON: readonly Format[] = ['json_schema', 'json_object', 'none'];

export const FORMAT_MATRIX: readonly FormatRow[] = [
  // The Messages API has no json_object mode; json_schema is sent from the 4.5 generation on.
  { row: 'anthropic-messages', spec: 'anthropic/claude-sonnet-4-6', schema: 'send', object: 'rejected', path: S },
  { row: 'claude-4-5 (manual)', spec: 'anthropic/claude-sonnet-4-5', schema: 'send', object: 'rejected', path: S },
  // Structured outputs are unverified before the 4.5 generation.
  { row: 'claude-4-early', spec: 'anthropic/claude-opus-4-1', schema: 'unsupported', object: 'rejected', path: SON },
  { row: 'xiaomi-mimo', spec: 'xiaomi/mimo-v2', schema: 'unsupported', object: 'send', path: SO },
  { row: 'minimax-m3.1', spec: 'minimax/MiniMax-M3.1', schema: 'unsupported', object: 'unsupported', path: SON },
  { row: 'openai (direct)', spec: 'openai/gpt-5', schema: 'unsupported', object: 'unsupported', path: SON },
  // Every other provider or wire.
  { row: 'other', spec: 'deepseek/deepseek-chat', schema: 'unsupported', object: 'unsupported', path: SON },
];

/** The daemon's pre-call refusal of a response format. */
export const FORMAT_REFUSAL: CallOutcome = { k: 'refused', status: 400, code: 'unsupported_setting', details: { setting: 'response_format' } };

/** What the daemon does with a call sent in `format` on this row: null when it goes to the model, else the refusal. */
export function daemonAnswer(row: FormatRow, format: Format): CallOutcome | null {
  if (format === 'none') return null;
  const cap = format === 'json_schema' ? row.schema : row.object;
  return cap === 'send' ? null : FORMAT_REFUSAL;
}
