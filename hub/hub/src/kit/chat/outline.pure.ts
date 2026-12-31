// What the outline of a chat says about each request of the person's: where it stands, and how its
// answer starts where the request alone says too little. Read from the turn's own blocks, nothing guessed.
import type { ConvBlock } from '../agent/source';
import { parseMd, plain } from '../agent/md';

export type AskState = 'done' | 'failed' | 'stopped' | 'needs' | 'running' | 'queued' | 'unsure';

/** Turns by the request they belong to: what a reload set apart (its section lines open turns without a request) joins the one before. */
export function groupsOf(turns: readonly (readonly ConvBlock[])[]): readonly (readonly ConvBlock[])[] {
  const out: ConvBlock[][] = [];
  for (const turn of turns) {
    const last = out.at(-1);
    if (turn[0]?.k === 'user' || !last) out.push([...turn]); else last.push(...turn);
  }
  return out;
}

/** From this length on a request says by itself what it was about; a shorter one ("Yes.", "Too dark.") stands with its answer. */
const TELLS = 16;
/** The first paragraph of the answer to a request too short to be found again by its own words. */
export function answerStart(ask: string, reply: string): string {
  if (ask.trim().length > TELLS) return '';
  const p = parseMd(reply.slice(0, 600)).find((x) => x.k === 'p');
  return p?.k === 'p' ? plain(p.c).trim() : '';
}
export function answerTo(ask: string, turn: readonly ConvBlock[]): string {
  const b = turn.findLast((x) => x.k === 'reply' && x.final);
  return b?.k === 'reply' ? answerStart(ask, b.text) : '';
}

/** Where a request stands. `open`: it is the newest turn and the chat still works on it or waits. */
export function stateOf(turn: readonly ConvBlock[], open: 'running' | 'needs' | null): AskState {
  const ask = turn.find((b) => b.k === 'user');
  if (ask?.k === 'user' && ask.queued) return 'queued';
  if (open) return open;
  if (turn.some((b) => (b.k === 'reply' ? b.streaming || b.unfinished : b.k === 'steps' && b.state === 'running'))) return 'running';
  for (let i = turn.length - 1; i >= 0; i -= 1) {
    const b = turn[i] as ConvBlock;
    if (b.k === 'reply' && b.final) return 'done';
    if (b.k !== 'line' || b.run) continue;
    if (b.recheck) return 'unsure';
    if (b.end && b.end.state !== 'failed') return 'stopped';
    if (b.tone === 'bad' || b.end || b.credit) return 'failed';
  }
  return ask?.k === 'user' && ask.note?.bad ? 'failed' : 'done';
}
