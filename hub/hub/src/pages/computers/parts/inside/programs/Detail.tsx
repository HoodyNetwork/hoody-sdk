// What a row shows when it is unfolded, on the row's own columns: its further addresses under the first one, the last lines
// it wrote, the facts, and every press that does not stand in the row.
import { ActionMenu, ExtLink, Facts, InfoTip, Link, PropagatingNote, TextButton, useFresh, useStrings, type Fact, type MenuEntry } from '@kit';
import { useState, type ReactNode } from 'react';
import { logsLinkFor } from '../../../../logs/links';
import { selOf, upText } from '../../../logic';
import pageStrings from '../../../strings.en.json';
import type { Alias, Computer } from '../../../types';
import { portUrl } from '../../../urls';
import { AddressTools, hostOf } from './Row';
import s from './programs.module.css';
import { useLastLines } from './reads';
import type { Place } from './rows';
import strings from './strings.en.json';

/** What can be done with one address. */
export function AddressMenu({ label, items }: { label: string; items: readonly MenuEntry[] }) {
  const t = useStrings(strings);
  return items.length ? <ActionMenu items={[...items]} label={t('address.more', { name: label })} about={{ name: label, sign: 'web' }} /> : null;
}

/** A new address takes a moment until it opens everywhere. */
export function FreshNote({ createdAt }: { createdAt: string }) {
  return useFresh(createdAt) ? <PropagatingNote createdAt={createdAt} /> : null;
}

/** One address. The one with the computer's ID in it is written out only when asked. */
export function Address({ url, label, secret, createdAt, menu, resetKey }: { url: string; label: string; secret: boolean; createdAt?: string | undefined; menu: readonly MenuEntry[]; resetKey: string }) {
  const t = useStrings(strings);
  const [shown, setShown] = useState(false);
  return (
    <li>
      {secret ? <span className={s.quiet}>{label}</span> : null}
      <div className={s.big}>
        {secret && !shown ? (
          <span className={s.hidden}>
            <span>{t('hidden')}</span>
            <TextButton aria-label={t('hidden.show.name', { name: label })} onPress={() => setShown(true)}>{t('hidden.show')}</TextButton>
            <InfoTip subject={t('hidden')} text={t('hidden.why')} />
          </span>
        ) : <span className={secret ? s.long : s.url}><ExtLink url={url} look="nav" revealed icon={false} name={label}>{hostOf(url)}</ExtLink></span>}
        <span className={s.tools}><AddressTools address={{ url, label, port: secret, up: true }} resetKey={resetKey} /><AddressMenu label={label} items={menu} /></span>
      </div>
      {createdAt ? <FreshNote createdAt={createdAt} /> : null}
    </li>
  );
}

/** The computer answers 400 for a log that is not there: nothing was written to it yet, or the program keeps none. */
const noLog = (q: { isError: boolean; error: unknown }): boolean => q.isError && (q.error as { status?: number } | null)?.status === 400;

export function Detail({ c, r, name, first, live, logs, aliasMenu, portMenu, buttons }: {
  c: Computer;
  r: Place;
  name: string;
  /** The address that stands in the row already. */
  first: string | undefined;
  live: boolean;
  /** The Logs page can be opened here. */
  logs: boolean;
  aliasMenu: (a: Alias) => MenuEntry[];
  portMenu: (port: number) => MenuEntry[];
  /** Every press that does not stand in the row. */
  buttons: ReactNode;
}) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const p = r.program;
  const broke = p?.state === 'failed' || p?.state === 'ended' || p?.state === 'restarting' || p?.broke !== undefined;
  // A program that failed usually says why in its errors. Many write everything to the normal output: with no errors
  // there, that is what shows.
  // A program with a range of ports has a log for each of them: the one in trouble, else the one that listens, else its first.
  const port = p?.range ? (p.broke ?? r.listeners[0]?.port ?? r.ports[0]) : undefined;
  const has = live && !!p && (!p.range || port !== undefined);
  const errors = useLastLines(c, p?.id ?? '', true, has && broke, port);
  const noErrors = errors.data?.length === 0 || noLog(errors);
  const normal = useLastLines(c, p?.id ?? '', false, has && (!broke || noErrors), port);
  const showErrors = broke && !noErrors;
  const lines = showErrors ? errors : normal;
  const own = r.listeners.filter((l) => l.kind === 'web' && portUrl(c, l.port) && portUrl(c, l.port) !== first);
  const named = r.aliases.filter((a) => a.url !== first);
  const process = r.listeners.find((l) => l.program)?.program;
  const facts: Fact[] = [
    ...(r.ports.length ? [{ label: t('detail.port'), value: r.ports.join(', ') }] : []),
    ...(process ? [{ label: t('detail.process'), value: process }] : []),
    ...(p && p.uptimeSeconds !== null ? [{ label: t('detail.up'), value: upText(p.uptimeSeconds, tp) }] : []),
    ...(p && p.boot !== null ? [{ label: t('detail.boot', { name: c.name }), value: t(p.boot ? 'detail.boot.on' : 'detail.boot.off') }] : []),
  ];
  return (
    <div className={s.detail}>
      {named.length + own.length ? (
        <ul className={s.addresses} aria-label={t('detail.addresses')}>
          {named.map((a) => <Address key={a.id} url={a.url} label={a.name} secret={false} createdAt={a.createdAt} menu={aliasMenu(a)} resetKey={c.id} />)}
          {own.map((l) => <Address key={l.port} url={portUrl(c, l.port)} label={t('detail.own', { port: l.port })} secret menu={portMenu(l.port)} resetKey={c.id} />)}
        </ul>
      ) : null}
      {live && p ? (
        <section className={s.log} aria-label={t('log.last')}>
          <div className={s.logHead}>
            <h4>{port === undefined ? t('log.last') : t('log.lastPort', { port })}</h4>
            {logs ? <Link variant="nav" aria-label={`${t('log')}: ${name}`} href={logsLinkFor({ computer: selOf(c), program: p.id, ...(port === undefined ? {} : { port }), ...(showErrors ? { output: 'errors' as const } : {}) })}>{t('log')}</Link> : null}
          </div>
          {!has || noLog(lines) ? <p className={s.quiet}>{t('log.no')}</p> : lines.isPending ? <p className={s.quiet}>{t('log.reading')}</p>
            : lines.isError ? <p className={s.quiet}>{t('log.failed')} <TextButton onPress={() => void lines.refetch()}>{t('again')}</TextButton></p>
              : lines.data.length ? <pre tabIndex={0} dir="ltr">{lines.data.join('\n')}</pre>
                : <p className={s.quiet}>{t('log.none')}</p>}
        </section>
      ) : null}
      {facts.length ? <div className={s.facts}><Facts layout="spec" columns={1} items={facts} label={t('detail.facts', { name })} /></div> : null}
      <div className={s.rest}>{buttons}</div>
    </div>
  );
}
