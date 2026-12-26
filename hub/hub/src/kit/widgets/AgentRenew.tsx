// "Renew sign-in", in the agent drawer's Access tab, on the web and in the terminal: the agent of the computer the Hub
// shows is signed in already, with a key made before the Hub's keys had some right (email, domains). A key never gains
// rights, so the person's press hands the agent a new one.
//
// Contract, in plain words:
//   - Nothing is drawn until core's agentRenewOffer says yes: the agent holds this account's own stored sign-in without a
//     realm limit, on the account's own computer. A sign-in limited to a realm shows no button: renewed, it would reach
//     every realm. Core asks the agent again after the press, before anything is sent.
//   - Only the press renews. Opening the tab reads.
//   - The line before the button says what the press does, and that the key in use goes, also one given by hand (the
//     agent does not tell which it was). Turns and Bots go on with the new key; what fails is a call to Hoody or to another
//     computer that is on its way when the agent changes its key, so the line says that too.
//   - A result belongs to the computer and account it was made for: another one shows its own, from the start.
import { useEffect, useRef, useState } from 'react';
import { agentRenewOffer, capture, maskAddress, renewAgentLogin, useCore, type RenewResult } from '@core';
import { Button } from '../controls/Button';
import { Row } from '../layouts/Stack';
import { SubSection } from '../layouts/anatomy/Section';
import { Band } from '../states/Band';
import { useStrings } from '../strings';
import strings from './AgentRenew.strings.en.json';

type Shown = 'done' | 'refused' | 'busy' | 'unknown';

/** What a renewal's answer shows; null for one that no longer belongs to this view. */
function shownOf(r: RenewResult): Shown | null {
  if (r.kind === 'stale') return null;
  if (r.kind === 'renewed') return 'done';
  if (r.kind === 'unknown') return 'unknown';
  return r.kind === 'refused' && r.reason === 'busy' ? 'busy' : 'refused';
}

const TONE = { done: 'ok', refused: 'warn', busy: 'neutral', unknown: 'warn' } as const;

export interface AgentRenewProps {
  /** The computer the drawer speaks about (its facts). Its name stands in the title only when it is the computer the Hub
   *  shows, whose agent the press is for. */
  computer: { id: string; name: string | null } | null;
}

/** Renew sign-in for the agent of the computer the Hub shows, when a renewal may be offered (see the contract). */
export function AgentRenew({ computer }: AgentRenewProps) {
  const core = useCore();
  const id = core.target?.container.id ?? '';
  return id ? <Renew key={`${core.account ?? ''} ${core.gen} ${id}`} name={(computer?.id === id && computer.name) || undefined} /> : null;
}

function Renew({ name }: { name: string | undefined }) {
  const t = useStrings(strings);
  const [offer, setOffer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    const ctx = capture();
    if (ctx.target) void agentRenewOffer(ctx, ctx.target).then((yes) => { if (live.current) setOffer(yes); });
    return () => { live.current = false; };
  }, []);
  const press = async () => {
    const ctx = capture();
    if (busy || !ctx.target) return;
    setBusy(true);
    setShown(null);
    const r = await renewAgentLogin(ctx, ctx.target);
    if (!live.current) return;
    setBusy(false);
    setShown(shownOf(r));
    // The agent's sign-in is another one now (signed out, or limited to a realm since): no second press.
    if (r.kind === 'refused' && r.reason === 'changed') setOffer(false);
  };
  if (!offer && !shown) return null;
  return (
    <SubSection title={name ? t('renew.title', { computer: maskAddress(name) }) : t('renew.titleUnnamed')} description={t('renew.line')}>
      {offer && <Row><Button size="sm" busy={busy} onPress={() => void press()}>{t('renew.press')}</Button></Row>}
      {shown && <Band size="table" tone={TONE[shown]}>{t(`renew.${shown}`)}</Band>}
    </SubSection>
  );
}
