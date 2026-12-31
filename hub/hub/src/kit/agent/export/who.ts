import { object, str, type Row, type Step } from './answers.js';
import type { Source, Speaker } from './types.js';

export function who(s: Source, row: Row, steps: Step[], summary: boolean) {
  const from: Row = object(row.from) ? row.from : {};
  const sender: Row = object(row.sender) ? row.sender : {};
  const peer: Row = object(row.peer) ? row.peer : {};
  const speaker = (who: Speaker, name = '') => ({ who, name });
  const helper = () => speaker('helper', str(row.delegate_title) || s.agent || str(from.id));
  const bot = () => speaker('bot', s.bot || (s.kind === 'bot' ? s.title : undefined));
  if (summary) return speaker('agent');
  if (row.provenance || row.kind === 'stop' || from.kind === 'system') return speaker('system');
  if (from.kind === 'delegate') return helper();
  if (peer.dir === 'in' && row.role === 'user') return speaker('bot', str(peer.name));
  if (from.kind === 'bot') return bot();
  if (peer.dir === 'out' && row.kind === 'peer') return speaker('system', str(peer.name));
  if (steps.some(b => b.kind === 'text' && typeof b.rules_len === 'number')) return bot();
  if (row.role === 'bot' || row.producer) return bot();
  if (row.role === 'event') return row.session_id && row.kind === 'report' ? helper() : speaker('system');
  if (row.role === 'assistant') return s.kind === 'task' ? helper() : speaker('agent', s.agent);
  if (row.role === 'user' && steps.length && steps.every(b => b.kind === 'tool_result' || b.kind === 'outcome_claims')) return speaker('system');
  if (from.kind === 'user' || row.role === 'user') {
    if (s.kind === 'task' && !from.kind && !row.sender) return s.bot ? bot() : speaker('agent');
    return speaker('person', str(sender.who) || str(sender.name) || str(sender.via));
  }
  return speaker('system');
}
