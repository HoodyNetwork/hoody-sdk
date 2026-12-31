import type { Log, Reads, Source, Step, Transcript } from './index.js';

export const source: Source = { id: 's', kind: 'chat', computer: 'home', realm: 'global', title: '猫' };
export const time = '2026-12-28T01:23:45Z';
export function transcript(id: string, messages: Transcript['messages']): Transcript {
  return { session_id: id, messages, realm: 'global', after_turn: 0, turns_total: 1, turns_returned: 1,
    turn_boundaries: [messages.length - 1], started_at: time, model: 'example' };
}
export const logRow = (seq: number): Log['items'][number] => ({ seq, role: 'user', at: time, text: String(seq) });
const greeting = 'Hello';
export function reads(blocks: Step[] = [{ kind: 'text', text: greeting }]): Reads {
  return {
    transcript: async id => transcript(id, [{ role: 'assistant', blocks }]),
    tasks: async () => ({ items: [] }),
    task: async (session_id, task_id) => ({ session_id, task_id, task: { id: task_id, status: 'done' },
      after_seq: -1, entries: [], trimmed: false, complete: true }),
    usage: async () => ({ items: [], totals: {}, next_after_id: 0, has_more: false }),
    log: async () => ({ items: [], next_since: 0, has_more: false }),
    archive: async () => ({ items: [], next_since: 0, has_more: false }),
  };
}

// Only the two invented test keys. Job 2 checks the real masker against hide.samples.json.
export const writing = {
  clean: (s: string) => s.replace(/[\u0000\u200b]/g, ''),
  hide(s: string) {
    let count = 0;
    const text = s.replace(/sk(?:-|%2D)live0123456789abcdef/g, () => {
      count++;
      return '[hidden]';
    });
    return { text, count };
  },
};
