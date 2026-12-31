// ChatModelDrawer: what connects the model of a chat that is not started yet (New chat, the AI panel's new conversation, a task for an
// agent). The models themselves stand in the one list (kit/pick ModelField); this window has no list of its own.
//
// Contract:
//   - It opens at what is missing: the sign-in of the picked model's plan, the provider that was pressed (`at`), or, with neither, all
//     providers. It leads to no other page: what was typed and the choice stay with the host.
//   - A model pressed before its provider was connected is the choice once it is (onPick); a provider pressed by its name only closes the
//     window, and the person picks. Closed before that, nothing has changed.
//   - `blocked`: the picked model can't run in this place for a reason no sign-in changes; it is said, with what leads on (`after`).
import { plan, providers, type Target } from '@core';
import { useMemo, type ReactNode } from 'react';
import { RowNote } from '../data/Display';
import { Stack } from '../layouts/Stack';
import { Drawer } from '../overlays/Drawer';
import { ModelChooser } from '../pickers/ModelChooser';
import type { ThinkingLevel } from '../pickers/modelPickLogic';
import type { PlanStep } from '../pickers/usePlanStep';
import { PlanSignIn, type PlanScreen } from '../pickers/PlanSignIn';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';

/** What stands between a picked plan's model and its answer, by the computer's own report. `ready`: nothing. `off`: signed in (or
 *  the sign-in could not be told) and not switched on for this realm, which the Hub sees to when the person sends. `signedOut`:
 *  the person must sign in (its program missing counts: the sign-in brings it). `tooOld`: the computer's agent cannot run it.
 *  `unknown`: not read, still loading, or it could not be told; that never stops anybody. */
export type PlanStands = 'ready' | 'off' | 'signedOut' | 'tooOld' | 'unknown';
export function planStands(cc: plan.ClaudeCode | null): PlanStands {
  const answers = cc ? plan.planAnswers(cc) : null;
  if (!cc || answers === null) return 'unknown';
  if (answers) return 'ready';
  if (cc.state === 'unavailable' || cc.state === 'agent_update') return 'tooOld';
  return cc.state === 'signed_in' || cc.state === 'sign_in_unknown' ? 'off' : 'signedOut';
}

/** What was pressed: a provider ('claude' | 'openai' | 'google', or its id), and the model where one was, with its level. */
/** `key`: the provider's key alone, where its plan can't be used. */
export interface ConnectAt { provider?: string | undefined; spec?: string | undefined; level?: ThinkingLevel | undefined; key?: boolean | undefined }

export interface ChatModelDrawerProps {
  /** Remembered width key (Drawer.resizeKey: unique in the Hub). */
  resizeKey: string;
  overlayId: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  /** Accessible name of the providers. */
  label: string;
  /** Where the chat runs: the computer, its address, and the chat's one realm. */
  computer: { id: string; name: string; project: string; server: string | undefined };
  target: Target | null;
  realm: string;
  catalogue: ModelCatalogue;
  claude: plan.ClaudeCode | null;
  agy: plan.Antigravity | null;
  /** The model in use or just picked: an ordinary spec, or a plan's (`claude-code/<id>`, `antigravity/<id>`). */
  value: string;
  at?: ConnectAt | null;
  /** The pressed provider's plan could not be read, where the host knows more of that than the providers' own programs say (its read failed). */
  unread?: boolean | undefined;
  blocked?: string | undefined;
  stands: PlanStands;
  /** The sign-in of that model's plan is on, or stopped with a reason. */
  signing: boolean;
  /** What it waits for from the code sent until the models stand there (usePlanStep). */
  step?: PlanStep | null;
  onPick: (spec: string, level: ThinkingLevel) => void;
  /** The plan answers now: the host reads the computer again. */
  onReady: () => void;
  /** Draws the sign-in's terminal (its details). */
  screen?: PlanScreen;
  /** Under it: a read that failed, with its retry. */
  note?: ReactNode;
  /** What the picked model needs that is done outside the window (a restart). */
  after?: (value: string) => ReactNode;
}

export function ChatModelDrawer(p: ChatModelDrawerProps) {
  const rules = useMemo(() => providers.rulesFor('default', { plans: true }), []);
  const { computer, catalogue: mc, stands, at } = p;
  const { id, name, project, server } = computer;
  const row = useMemo(() => ({ id, name, row: { id, project_id: project, ...(server ? { server_name: server } : {}) } }), [id, name, project, server]);
  const member = plan.planModelOf(p.value)?.member ?? null;
  const cc = member === 'antigravity' ? p.agy : p.claude;
  const signs = !at && member !== null && (p.signing || (p.step ?? null) !== null || stands === 'off' || stands === 'signedOut' || stands === 'tooOld');
  // The model in use whose provider isn't connected any more: its own provider, not all of them.
  const lost = !at && member === null && p.value !== '' && mc.evidence !== null && providers.readinessOf(mc.evidence, p.value) === 'needs_key';
  const cat = mc.evidence?.catalogue.state === 'ok' ? mc.evidence.catalogue.value.cat : null;
  const from = at ?? (lost ? { provider: cat?.byPrefix[providers.prefixOf(p.value)]?.id ?? providers.prefixOf(p.value), spec: p.value } : {});
  // The pressed plan could not be read: its window stays, starts nothing by itself, and the host's note offers to look again.
  const pressed = at?.provider === 'claude' ? p.claude : at?.provider === 'google' ? p.agy : null;
  const unread = p.unread ?? (pressed !== null && plan.planAnswers(pressed) === null);
  return (
    <Drawer sign="ai" resizeKey={p.resizeKey} overlayId={p.overlayId} isOpen={p.isOpen} onOpenChange={p.onOpenChange} title={p.title} subtitle={p.subtitle} size="md">
      {p.isOpen && (
        <Stack gap={3}>
          {at?.key ? p.note : null}
          {p.blocked && !at ? <RowNote>{p.blocked}</RowNote> : signs ? (
            <PlanSignIn
              member={member} target={p.target} realm={p.realm} computer={name} screen={p.screen} tooOld={stands === 'tooOld'} step={p.step ?? null} onReady={p.onReady}
              {...(cc?.state === 'signed_in' ? { signedIn: 'off' as const } : {})}
            />
          ) : (
            <ModelChooser
              key={`${id}|${from.provider ?? ''}|${from.spec ?? ''}`} label={p.label} catalogue={mc} computer={row} value={p.value} rules={rules} purpose="default" offer={{ endpoint: true }}
              {...(p.at?.key ? {} : { planSignIn: { realm: p.realm, screen: p.screen } })}
              connect={{ ...from, ...(unread ? { ask: true, unread: true } : {}), onReady: p.onReady, onEnd: () => { p.onReady(); p.onOpenChange(false); } }}
              onChoose={(c) => { if (c.kind === 'model') p.onPick(c.spec, (at?.spec === c.spec ? at.level : undefined) ?? ''); }}
            />
          )}
          {p.after?.(p.value)}
          {at?.key ? null : p.note}
        </Stack>
      )}
    </Drawer>
  );
}
