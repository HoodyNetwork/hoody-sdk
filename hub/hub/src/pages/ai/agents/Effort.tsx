// An agent's reasoning effort on its page: the Overview's "How much it thinks"
// setting row, right under its model, its value the Hub's dropdown with the words and lines of the chip beside a message box. Only the levels its model takes are offered (modelLevels.ts); a model that takes none has no row, unless a level is
// held that can then be taken away. An agent without a model of its own runs on the chat's, so every level is offered and the help
// says what a model without that level does. Default removes the agent's line; "adaptive", which a file can hold, is shown until a
// level is picked and is not offered. A
// pick other than the current level is sent once (effortHold.ts: PATCH /agents/<name>/effort, then the agents list read
// back) and called saved only when the list shows it; the list shows the pick while it is sent and the stored level
// after. An unknown outcome is held by core, keyed by the project, computer, realm and agent, so the row shows "may
// have gone through" with Check again (a read, never a second send) after leaving and coming back, and the Select stays
// off while it is held; Stop tracking (a text button under the row's outcome, after the page's own warning) lets it go.
// A refusal (the daemon wrote nothing) says which one in plain words. Product-owned agents (the Bot) keep the read-only
// fact: the route refuses them.
import { useActionLink } from '../auto/actionLink';
import { ConfirmDialog, SettingRow, useStrings } from '@kit';
import levelStrings from '@kit/agent/ThinkLevel.strings.en.json';
import { agent as agentCore, providers } from '@core';
import { useMemo, useState } from 'react';
import type { ModelAt } from '../modelHold';
import { failedUi, pendingUi, type Ui } from '../parts/outcome';
import { Choose } from '../place/Choose';
import { routes } from '../routes';
import { checkEffort, sendEffort, stopEffort, useHeldEffort, type AgentEffort, type EffortApi } from './effortHold';
import type { AgentRow } from './logic';
import { isLevel, useEffortName, useModelLevels, type Level } from './modelLevels';
import { useToolsAt, type ToolsAt } from './toolsData';
import strings from './strings.en.json';
import aiStrings from '../strings.en.json';

/** The list's rows that are no level: the model's own setting, and a word of the file that is none ("adaptive"). */
const DEFAULT = 'default';
const OTHER = 'other';

/** The agent's two calls on this computer and realm, through core (admission, realm rules, change outcomes). */
export function effortApi(at: ToolsAt): EffortApi {
  return {
    agentEffort: (realm, agent, effort) => providers.call(routes.agentEffort, { target: at.target, realm, params: { name: agent }, body: { effort } }, true),
    agents: (realm) => providers.call(routes.agents, { target: at.target, realm }, false),
  };
}

/** The last change's outcome on the row: saved, refused or not sent. An unknown outcome is core's hold (useHeldEffort). */
type RowUi = { out: Ui; detail?: string };

export interface AgentEffortProps {
  /** `model`: the one the row stands under. */
  agent: Pick<AgentRow, 'name' | 'productOwned' | 'model' | 'effort'>;
  /** Told once the list read back shows the new level: the host reads its list again (the row then shows it). */
  onSaved?: () => void;
}

export function AgentEffortRow({ agent, onSaved }: AgentEffortProps) {
  const t = useStrings(strings);
  const ta = useStrings(aiStrings);
  const at = useToolsAt();
  const tl = useStrings(levelStrings);
  const words = useEffortName();
  const own = useModelLevels(at?.target ?? null, agent.productOwned ? '' : agent.model);
  // The level being sent: the list shows it until the send settles.
  const [sending, setSending] = useState<Level | null>(null);
  const busy = sending !== null;
  const [ui, setUi] = useState<RowUi | null>(null);
  const [still, setStill] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const holdAt = useMemo((): ModelAt | null => (at ? { project: at.target.project.id, computer: at.target.container.id, realm: at.realm } : null), [at]);
  const held = useHeldEffort(holdAt, agent.name);
  // While this mount's own send runs, the row shows it busy, not held.
  const shown = busy ? null : held;
  const heldId = shown?.id ?? null;
  const heldOut = useMemo(() => (heldId ? pendingUi() : undefined), [heldId]);
  useActionLink('effort-', true, (what) => {
    if (what === 'stop' && !agent.productOwned && shown && !shown.inFlight) setAsked(true);
  });
  const current: Level = isLevel(agent.effort) ? agent.effort : '';
  const other = sending === null && !isLevel(agent.effort) ? words(agent.effort) : undefined;
  // While its model's levels are read nothing can be picked: a level it does not take must not be on offer meanwhile.
  const canChange = at !== null && !busy && !held && own !== undefined;

  const saved = (e: AgentEffort) => {
    setUi({ out: { kind: 'done' }, detail: t('effort.saved', { name: agent.name, effort: words(e) }) });
    onSaved?.();
  };

  const save = async (effort: string) => {
    if (!isLevel(effort) || !at || !holdAt || !canChange || effort === agent.effort) return;
    setSending(effort);
    setUi(null);
    const r = await sendEffort(effortApi(at), holdAt, agent.name, effort);
    setSending(null);
    if (r.state === 'saved') return saved(effort);
    if (r.state === 'not_held') return setUi({ out: { kind: 'not_sent' }, detail: ta('def.notHeld') });
    if (r.state === 'failed') {
      // (A level its model does not have comes back with the levels it takes: failedUi says them.)
      const out = failedUi(r.err);
      if (out.kind === 'pending') return;
      // A 400 bad_request is the daemon's refusal, nothing written. The answer names no reason, and the daemon checks the
      // whole file's model settings with the new line (Extra high on a model that does not take it, thinking: disabled, or
      // any other invalid setting), so the page names the possible causes, never one as the cause.
      if (r.err.code === 'bad_request' && !r.err.details.efforts) return setUi({ out: { kind: 'failed' }, detail: t('effort.refused', { name: agent.name }) });
      setUi({ out });
    }
  };

  const check = async (): Promise<boolean> => {
    if (!shown || !at || !holdAt) return false;
    const h = shown;
    const r = await checkEffort(effortApi(at), holdAt, agent.name, h);
    if (r.state === 'saved') {
      if (h.effort !== null) saved(h.effort);
      return true;
    }
    if (r.state === 'not_confirmed') setStill(h.id);
    return false;
  };

  const stop = async () => {
    setAsked(false);
    if (shown) await stopEffort(shown);
  };

  if (agent.productOwned) return null;
  // Its model takes no level and none is set: nothing to choose (an outcome still on the row stays readable).
  if (own?.length === 0 && agent.effort === '' && !busy && !shown && ui === null) return null;
  // Without a model of its own it runs on the chat's, whichever that is: every level. A model whose levels nobody says: only Default.
  const takes = agent.model === '' ? agentCore.EFFORTS : own ?? [];
  const now = sending ?? current;
  // A level that is set and that this model does not have does not count: Default stands there unchosen, so a press on it takes it away.
  const lacks = now !== '' && takes.length > 0 && !takes.includes(now);
  const rows: Level[] = ['', ...takes, ...(now && !lacks && !takes.includes(now) ? [now] : [])];
  const levels = [
    ...rows.map((l) => ({ value: l || DEFAULT, label: tl(`tl.${l || 'default'}` as 'tl.low'), description: tl(`tl.${l || 'default'}.line` as 'tl.low.line') })),
    ...(other ? [{ value: OTHER, label: other }] : []),
  ];
  // Stop tracking (on the row's outcome line, after Check again) is offered only once no request of the change may still be
  // out (core refuses it before); the page asks first.
  const onStop = shown && !shown.inFlight ? () => setAsked(true) : undefined;
  const heldWords = shown ? (still === shown.id ? t('model.stillNot') : pendingUi().message) : null;
  return (
    <>
      <SettingRow
        label={t('ov.effort')}
        help={t(agent.model === '' ? 'effort.helpChat' : 'effort.help')}
        outcome={shown ? heldOut : ui?.out}
        // noDetails: the flow's answer is already in words (pendingUi, failedUi or the page's own sentence).
        detail={shown ? heldWords : (ui?.detail ?? ui?.out.message)}
        onCheck={shown ? check : undefined}
        onStop={onStop}
      >
        {({ helpId }) => (
          <Choose<string>
            aria-label={t('ov.effort')}
            aria-describedby={helpId}
            options={levels}
            value={other ? OTHER : lacks ? undefined : now || DEFAULT}
            placeholder={tl('tl.default')}
            {...(lacks ? { description: tl('tl.lacks', { level: tl(`tl.${now}` as 'tl.low') }) } : {})}
            onChange={(id) => { if (id !== OTHER) void save(id === DEFAULT ? '' : id); }}
            isDisabled={!canChange}
          />
        )}
      </SettingRow>
      <ConfirmDialog sign="ai"
        overlayId="ai-agent-effort-stop"
        isOpen={asked}
        onOpenChange={setAsked}
        tone="danger"
        title={t('model.stop.title')}
        body={t('model.stop.body')}
        confirmLabel={t('model.stop.confirm')}
        onConfirm={() => void stop()}
      />
    </>
  );
}
