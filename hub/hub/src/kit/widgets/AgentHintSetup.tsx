// The Set up tab of the agent drawer on the web: Hoody Agent first (nothing to set up), then the three ways for an agent of your
// own as tiles, the chosen one's commands in a dark field, and the way on to a prompt. The commands are agentHints.ts's, as they
// are. The terminal draws the same parts in its own way (AgentHint.term.tsx).
import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '../controls/Button';
import { Link } from '../controls/Link';
import { CopyButton } from '../data/Ids';
import idStrings from '../data/Ids.strings.en.json';
import { Icon, type IconName } from '../icons';
import { Heading } from '../layouts/anatomy/Heading';
import { PickTiles } from '../pick/PickTiles';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { useStrings } from '../strings';
import strings from './AgentHint.strings.en.json';
import { AGENT_KINDS, CONNECT_GUIDE_HREF, currentPlatformHosts, readAgentKind, saveAgentKind, setupLines, type AgentKind } from './agentHints';
import type { Choice } from './AgentHintParts';
import s from './AgentHint.module.css';

type Key = keyof typeof strings;
const k = (key: string) => key as Key;

const SIGNS: Readonly<Record<AgentKind, PixelSignName>> = { coding: 'program', chat: 'chat', cli: 'terminal' };

/** Whose agents take each way, by the marks the Hub has: the README of the SDK names them ("In a coding agent", "In your AI chat").
 *  One command serves all of them, so a mark is read, not pressed. */
const MAKERS: Readonly<Record<AgentKind, readonly { icon: IconName; name: string }[]>> = {
  coding: [{ icon: 'claude', name: 'Claude Code' }, { icon: 'openai', name: 'Codex' }, { icon: 'gemini', name: 'Gemini CLI' }, { icon: 'opencode', name: 'OpenCode' }],
  chat: [{ icon: 'claude', name: 'Claude' }, { icon: 'openai', name: 'ChatGPT' }, { icon: 'gemini', name: 'Gemini' }],
  cli: [],
};

/** Lines read one under the other, each with its sign. */
export function SignRows({ label, items }: { label: string; items: readonly { id: string; sign: ReactNode; title: string; line?: string; /** The one press that belongs to this line, under its words. */ action?: ReactNode }[] }) {
  return (
    <ul className={s.rows} aria-label={label}>
      {items.map((x) => (
        <li key={x.id} className={s.row}>
          <span className={s.sign} aria-hidden="true">{x.sign}</span>
          <span className={s.words}>
            <span className={s.name}>{x.title}</span>
            {x.line && <span className={s.why}>{x.line}</span>}
            {x.action && <span className={s.rowAct}>{x.action}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The commands of one way, each with its Copy always in sight. */
function Commands({ label, lines, typed }: { label: string; lines: readonly { caption: string; code: string }[]; /** Typed into a shell: a `$` before it, never copied. */ typed: boolean }) {
  const ids = useStrings(idStrings);
  return (
    <figure className={s.term} aria-label={label}>
      {/* No Copy all: in every way two of the lines are one or the other, and nobody should run both. */}
      <div className={s.termHead}>{label}</div>
      <ol className={s.termLines}>
        {lines.map((l) => {
          const cut = typed ? l.code.search(/\s/) : -1;
          return (
            <li key={l.caption}>
              {/* One line with the field's own name needs no second one. */}
              {l.caption !== label && <span className={s.termWhat}>{l.caption}</span>}
              <span className={s.termLine}>
                {typed && <span className={s.termSign} aria-hidden="true">$</span>}
                <code dir="ltr" translate="no">{cut > 0 ? <><b>{l.code.slice(0, cut)}</b>{l.code.slice(cut)}</> : l.code}</code>
                <CopyButton text={l.code} label={ids('code.copyLine', { caption: l.caption })} className={s.termCopy} />
              </span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

export function SetupTab({ choice, toPrompts, close }: { choice: Choice; /** Opens the Prompts tab for that agent. */ toPrompts: (to: 'hoody' | 'remote') => void; close: () => void }) {
  const t = useStrings(strings);
  const hosts = useMemo(() => currentPlatformHosts(), []);
  const [kind, setKind] = useState<AgentKind>(() => readAgentKind());
  const makers = MAKERS[kind];
  return (
    <div className={s.setup}>
      <div className={s.none}>
        <PixelSign name="bot" size={32} />
        <span className={s.words}>
          <span className={s.name}>{t('hint.setup.none')}</span>
          <span className={s.why}>{choice.hoodyLine}</span>
        </span>
        <Button size="sm" variant="secondary" chip={false} isDisabled={choice.block !== undefined} disabledReason={choice.reason} onPress={() => toPrompts('hoody')}>{t('hint.setup.useHoody')}</Button>
      </div>
      <section className={s.own}>
        <div>
          <Heading>{t('hint.setup.title')}</Heading>
          <p className={s.why}>{t('hint.setup.ownLead')}</p>
        </div>
        <PickTiles<AgentKind>
          label={t('hint.setup.picker')}
          value={kind}
          onChange={(next) => {
            setKind(next);
            saveAgentKind(next);
          }}
          options={AGENT_KINDS.map((id) => ({ value: id, sign: SIGNS[id], label: t(k(`hint.setup.kind.${id}`)), description: t(k(`hint.setup.short.${id}`)) }))}
        />
        <p className={s.step}>{t(k(`hint.setup.step.${kind}`))}</p>
        {makers.length > 0 && (
          <div className={s.makers}>
            <span aria-hidden="true">{t('hint.setup.works')}</span>
            <ul aria-label={t('hint.setup.works')}>
              {makers.map((m) => <li key={m.name}><Icon name={m.icon} /><span>{m.name}</span></li>)}
              <li>{t(k(`hint.setup.others.${kind}`))}</li>
            </ul>
          </div>
        )}
        <Commands label={t(k(`hint.setup.block.${kind}`))} typed={kind !== 'chat'} lines={setupLines(kind, hosts).map((l) => ({ caption: t(k(`hint.setup.cap.${l.cap}`)), code: l.text }))} />
        <Link href={CONNECT_GUIDE_HREF} variant="nav" onPress={close}>{t('hint.setup.more')}</Link>
      </section>
      <div className={s.next}>
        <span className={s.words}>
          <span className={s.name}>{t('hint.setup.next')}</span>
          <span className={s.why}>{t('hint.setup.nextLine')}</span>
        </span>
        <Button size="sm" variant="secondary" onPress={() => toPrompts('remote')}>{t('hint.setup.nextGo')}</Button>
      </div>
    </div>
  );
}
