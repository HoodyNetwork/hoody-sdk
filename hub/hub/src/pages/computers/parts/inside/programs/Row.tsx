// One program, one line: what it is and whether it works; its address, who can open it, and Open. A press on the row unfolds
// everything else. One that needs a look says its reason in full and has one button; its address comes when it is unfolded.
import { maskAddress } from '@core';
import { Button, CopyButton, ExtLink, Icon, InfoTip, PixelSign, QrButton, StatusPill, TextButton, openOutside, useStrings, type PixelSignName } from '@kit';
import { StateWord } from '@kit/look';
import { useId, useRef, useState, type ReactNode } from 'react';
import strings from './strings.en.json';
import s from './programs.module.css';

export interface RowAddress {
  url: string;
  /** What it is, for the buttons' names. */
  label: string;
  /** The port's own long address: it holds the computer's ID, so it shows itself only when asked. */
  port: boolean;
  /** Something answers there now. */
  up: boolean;
}

export interface RowState { tone: 'ok' | 'danger' | 'warn' | 'neutral' | 'info'; word: string; tip?: string;
  /** Beside a program that works: only some of its ports run. `short`: all of them should. */
  some?: { word: string; short: boolean } }

export interface ProgramRowProps {
  name: string;
  sign: PixelSignName;
  /** What it is, or why it does not work. */
  line: ReactNode;
  failed: boolean;
  /** It broke, and unfolded it shows the last lines of its log. */
  log: boolean;
  /** Unfolded when it first shows. */
  startOpen: boolean;
  /** Null: nothing is known about it, so nothing is said. */
  state: RowState | null;
  address: RowAddress | null;
  more: number;
  /** In the address's place where it has none: who reaches it, and the way to give it one. */
  noAddress?: ReactNode;
  who: ReactNode;
  /** The one or two presses that come first here. */
  actions: ReactNode;
  resetKey: string;
  /** Beside its address and under it while the row is unfolded: what can be done with that address, and that a new one
   *  takes a moment. */
  addressMenu?: ReactNode;
  addressNote?: ReactNode;
  children: ReactNode;
}

export const hostOf = (url: string): string => { try { const u = new URL(url); return u.host + (u.pathname === '/' ? '' : u.pathname); } catch { return url; } };

function AddressWords({ address }: { address: RowAddress }) {
  const t = useStrings(strings);
  const [shown, setShown] = useState(false);
  // Only an address with an id in it is a secret; a name the person gave is read whole.
  const hidden = address.port && maskAddress(address.url) !== '' && !shown;
  if (hidden) return (
    <span className={s.hidden}>
      <span>{t('hidden')}</span>
      <TextButton aria-label={t('hidden.show.name', { name: address.label })} onPress={() => setShown(true)}>{t('hidden.show')}</TextButton>
      <InfoTip subject={t('hidden')} text={t('hidden.why')} />
    </span>
  );
  return <span className={s.host} data-long={address.port ? '' : undefined}><ExtLink url={address.url} look="nav" revealed icon={false} name={address.label}>{hostOf(address.url)}</ExtLink></span>;
}

/** Copy and QR code of an address. */
export function AddressTools({ address, resetKey }: { address: RowAddress; resetKey: string }) {
  const t = useStrings(strings);
  return (
    <>
      <CopyButton text={address.url} label={t('copy', { name: address.label })} />
      <QrButton url={address.url} name={address.label} size="sm" resetKey={resetKey} reach={address.port ? 'port' : 'alias'} />
    </>
  );
}

export function ProgramRow({ name, sign, line, failed, log, startOpen, state, address, more, noAddress, who, actions, resetKey, addressMenu, addressNote, children }: ProgramRowProps) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(startOpen);
  const id = useId();
  const nameRef = useRef<HTMLButtonElement>(null);
  // Its first address keeps its place in the column, folded or not; the further ones stand under it while it is unfolded.
  // The press that unfolded it goes then: the focus moves to the row's name.
  const unfold = () => { setOpen(true); nameRef.current?.focus(); };
  const stands = (
    <span className={s.state}>{state ? <StatusPill plain dot tone={state.tone} {...(state.tip ? { tip: state.tip } : {})}>{state.word}</StatusPill> : null}
      {state?.some ? <span className={s.some}>{state.some.short ? <StateWord tone="wait" label={state.some.word} /> : state.some.word}</span> : null}</span>
  );
  return (
    <li className={s.row} data-failed={failed ? '' : undefined} data-open={open ? '' : undefined}>
      <div className={s.line}>
        <PixelSign name={sign} size={28} />
        <div className={s.names}>
          <span className={s.nameLine}>
            <button ref={nameRef} type="button" className={s.name} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><bdi>{name}</bdi></button>
            {failed ? stands : null}
          </span>
          <span className={s.what}>{line}{log && !open ? <> <TextButton aria-label={t('why.name', { name })} aria-expanded={false} aria-controls={id} onPress={unfold}>{t('why')}</TextButton></> : null}</span>
        </div>
        {failed ? null : stands}
        <div className={s.where}>
          {!address ? noAddress : (
            <>
              <span className={s.address}>
                <AddressWords key={address.url} address={address} />
                {more > 0 && !open ? <span className={s.more}><TextButton aria-label={t('more', { count: more })} aria-expanded={false} aria-controls={id} onPress={unfold}>{`+${more}`}</TextButton></span> : null}
                <span className={s.tools}><AddressTools address={address} resetKey={resetKey} />{open ? addressMenu : null}</span>
              </span>
              {open ? addressNote : null}
            </>
          )}
        </div>
        <div className={s.who}>{who ? <><span className={s.quiet}>{t('who.title')}</span>{who}</> : null}</div>
        <div className={s.acts}>
          {actions}
          {address?.up ? <Button size="sm" chip={false} aria-label={t('open.name', { name })} onPress={() => openOutside(address.url, { shownAs: address.label })}>{t('open')}</Button> : null}
        </div>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size="sm" className={s.cue} />
      </div>
      <div id={id} hidden={!open}>{open ? children : null}</div>
    </li>
  );
}
