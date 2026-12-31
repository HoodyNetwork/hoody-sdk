// "Repeat" on the page New: a new chat with a message sent before, as that message was sent: on the same computer, in the same realm and
// folder, with the same role and model, and never freer than its chat is. What the chat's row does not say for certain is not guessed, and
// what this page would start elsewhere is not started: there is no Repeat then, only the message.
import { plan } from '@core';
import type { StartOpts } from '@kit';
import type { ChatRow } from '../parts/chats.logic';
import { folderOk, GENERAL, NEVER, type ApprovalsStart } from './logic';

/** How that chat asks before it acts (GET /sessions/{id}/approval). */
export interface Asked { strict: boolean; yolo: boolean | null }

/** Where a chat started now would be, and what it would do without a word about approvals: that is the most a repeated one gets. */
export interface Here { realm: string; computer: string; asks: ApprovalsStart }

export type Repeat =
  | { ok: true; opts: StartOpts; /** As the model lists name it. */ model: string; /** null: the usual one. */ role: string | null; asks: 'strict' | 'asks' | 'everything' }
  | { ok: false; why: 'model' | 'folder' | 'permission' | 'realm' | 'computer' | 'role' };

/** The model as a start names it. A row on a plan carries the plan's own id ("claude-opus-5-6"), any other row `<provider>/<model>`. */
function specOf(chat: Pick<ChatRow, 'model' | 'claude' | 'agy'>): string | null {
  const model = chat.model ?? '';
  const member = chat.claude ? 'claude' as const : chat.agy ? 'antigravity' as const : null;
  if (!member) return model.includes('/') && !/^(claude-code|antigravity)\//u.test(model) ? model : null;
  const own = member === 'claude' ? 'claude-code/' : 'antigravity/';
  return model === '' ? null : model.startsWith(own) ? model : model.includes('/') ? null : plan.planSpec(member, model);
}

export function repeatOf(chat: Pick<ChatRow, 'realm' | 'on' | 'cwd' | 'agent' | 'model' | 'claude' | 'agy'>, asked: Asked | null, here: Here): Repeat {
  // A row names the computer its chat works on; an older agent's row names none.
  if (chat.on && chat.on !== here.computer) return { ok: false, why: 'computer' };
  if (chat.realm !== here.realm) return { ok: false, why: 'realm' };
  if (!asked || (!asked.strict && asked.yolo === null)) return { ok: false, why: 'permission' };
  if (chat.cwd === '' || !folderOk(chat.cwd)) return { ok: false, why: 'folder' };
  const model = specOf(chat);
  if (model === null) return { ok: false, why: 'model' };
  const asks = asked.strict ? 'strict' : asked.yolo && here.asks === 'everything' ? 'everything' : 'asks';
  const agent = chat.agent;
  if (!agent || NEVER.has(agent)) return { ok: false, why: 'role' };
  return {
    ok: true, asks, model, role: agent === GENERAL ? null : agent,
    opts: {
      agent,
      ...(chat.claude ? { claude: { model } } : chat.agy ? { antigravity: { model } } : { model }),
      cwd: chat.cwd,
      strict: asks === 'strict',
      ...(asks === 'asks' ? { askFirst: true as const } : {}),
    },
  };
}
