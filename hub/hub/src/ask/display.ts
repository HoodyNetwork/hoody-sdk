// The source and the first frame of the dock share this projection. Match retries and saved copies
// against the original blocks first. Neither a delivery nor a closing line proves that a send succeeded.
import { deliveries, endedBy, replyBody, type Sender } from '@kit/agent/messageText';
import type { Block, Row, TrailRow } from './conv';
import type { CardView } from './engine';
import { withoutWentAgain } from './rowActions';

/** `turn`: on a failure line that stands for a whole saved answer, the turn whose menu that answer would have carried. */
export type DisplayBlock = Block & { waitingRow?: TrailRow; sender?: Sender; diagnostic?: true; turn?: number };

export function displayBlocks(raw: readonly Block[], gates?: readonly CardView[]): DisplayBlock[] {
  const blocks = withoutWentAgain(raw);
  const out: DisplayBlock[] = [];
  // An answer that is only an error code is drawn as its failure line. That line takes over the turn's menu.
  const turns = new Map<Block, number>();
  blocks.forEach((b, i) => {
    // A local request already holds the words as typed. Only an echo or saved row carries the delivery envelope.
    if (b.k === 'user' && !b.msg.key && b.msg.state === 'sent') {
      const parts = deliveries(b.msg.text);
      if (parts.length) {
        parts.forEach(({ sender, text, at }, j) => {
          const msg = { ...b.msg, text, at: b.msg.at || at };
          // Attachments belong to the original row. Show them once.
          if (j) { delete msg.pics; delete msg.files; delete msg.imgs; }
          out.push({ ...b, key: j ? b.key + ':part' + j : b.key, sender, msg });
        });
        return;
      }
    }
    // An interrupted answer may have been withheld with the steps until its last response can be checked.
    if (b.k === 'trail' && !b.output && b.rows.some(row => row.k === 'note' && replyBody(row.text).code)) {
      const rows = b.rows.flatMap<Row>(row => {
        if (row.k !== 'note') return [row];
        const { text } = replyBody(row.text);
        return text ? [{ ...row, text }] : [];
      });
      if (rows.length || b.total) out.push({ ...b, rows });
      return;
    }
    if (b.k === 'reply') {
      const { text, code } = replyBody(b.text);
      if (code) {
        if (text) out.push({ ...b, text });
        // A steps warning belongs to the same outcome.
        const next = blocks[i + 1];
        const end = next?.k === 'notice' && next.label === 'ask.effects' ? blocks[i + 2] : next;
        const turn = text ? undefined : b.turn;
        if (end?.k === 'outcome' || end?.k === 'error') {
          if (turn !== undefined) turns.set(end, turn);
        } else if (b.refused) {
          out.push({ k: 'error', key: b.key + ':failure', area: b.area, operation: b.operation, code: b.refused, retryAt: null, ...(turn !== undefined ? { turn } : {}) });
        } else if (endedBy(code)) {
          out.push({ k: 'outcome', key: b.key + ':failure', area: b.area, operation: b.operation, state: endedBy(code)!, code: '', retryAt: null, effects: false, retry: null, ...(turn !== undefined ? { turn } : {}) });
        } else {
          out.push({ k: 'error', diagnostic: true, key: b.key + ':failure', area: b.area, operation: b.operation, code, retryAt: null, ...(turn !== undefined ? { turn } : {}) });
        }
        return;
      }
    }
    const turn = turns.get(b);
    out.push(turn === undefined ? b : { ...b, turn });
  });
  // After the yes the agent runs the waiting step in a new turn, under the same id: it stands once, where it runs, and the row that
  // waited goes.
  const later = new Set<string>();
  for (let i = out.length - 1; i >= 0; i--) {
    const b = out[i]!;
    if (b.k !== 'trail') continue;
    const gone = new Set<Row>();
    for (const r of [...b.rows].reverse()) {
      if (r.k !== 'step' || !r.step.id) continue;
      if (r.step.waits && later.has(r.step.id)) gone.add(r);
      later.add(r.step.id);
    }
    if (!gone.size) continue;
    const rows = b.rows.filter(r => !gone.has(r)), total = b.total - gone.size;
    if (rows.length || total > 0) out[i] = { ...b, rows, total, shown: b.shown - gone.size };
    else out.splice(i, 1);
  }
  // A saved result can outlive its card. Only the last such row can belong to the open approval, also while its decision is on its way.
  if (gates?.some(c => !c.helper && !c.gate.invalid && c.gate.kind === 'confirm')) {
    for (let i = out.length - 1; i >= 0; i--) {
      const b = out[i]!;
      if (b.k !== 'trail') continue;
      const waitingRow = b.rows.findLast((r): r is TrailRow => r.k === 'step' && !!r.step.waits);
      if (waitingRow) { out[i] = { ...b, waitingRow }; break; }
    }
  }
  return out;
}
