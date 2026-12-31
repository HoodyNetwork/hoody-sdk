// Why a request failed: a log line holds no error text, the program that answered it does. Its newest error lines stand here,
// with the way to its whole output. The log names only Hoody's own programs (hoody-<name>); a person's own website has the port
// it answers on in its address, and its program is the one that says it uses that port. Without exactly one, nothing is
// guessed. A program's lines carry no time of their own, and the title does not claim one.
import { CodeBlock, SubSection, TextButton } from '@kit';
import { useEffect, useState } from 'react';
import type { LogsApi } from '../api';
import type { DataItem } from '../logic';
import * as R from '../rules';
import { HubLogsScrub } from '../scrub';
import s from './Logs.module.css';
import { type T } from './words';

const LINES = 5;

/** Who answered a request, as far as its log row says it. */
export interface Answerer { service?: string; port?: number }

export function answererOf(it: DataItem): Answerer | null {
  if (it.kind !== 'kit' || it.row.source === 'backend') return null;
  const service = it.row.serviceName;
  if (typeof service === 'string' && service) return service === 'bots' ? null : { service };
  const port = /^https?:\/\/[^/?#]*-https?-(\d{1,5})\./i.exec(String(it.row.url ?? ''))?.[1];
  return port ? { port: Number(port) } : null;
}

interface Listed { id?: unknown; name?: unknown; ready_port?: unknown; port_range?: { start?: unknown; end?: unknown } | null }

/** The one program that answered; null when none or several could have. */
export function programOf(list: readonly (Listed | null)[], by: Answerer): Listed | null {
  const { service, port } = by;
  const hits = list.filter((p): p is Listed => !!p && (service !== undefined
    ? p.name === service || p.name === `hoody-${service}`
    : port !== undefined && (p.ready_port === port || (typeof p.port_range?.start === 'number' && typeof p.port_range.end === 'number' && port >= p.port_range.start && port <= p.port_range.end))));
  return hits.length === 1 ? hits[0] as Listed : null;
}

export function Wrote({ t, api, by, onOpen }: { t: T; api: LogsApi; by: Answerer; onOpen: (program: string, port?: number) => void }) {
  const { service, port } = by;
  const [found, setFound] = useState<{ id: string; name: string; text: string; port?: number } | null>(null);
  useEffect(() => {
    const ac = new AbortController(), o = { signal: ac.signal };
    setFound(null);
    void (async () => {
      const list = (await api.kit('daemon', '/api/v1/daemon/programs', o) as { programs?: Listed[] } | null)?.programs;
      const p = Array.isArray(list) ? programOf(list, { ...(service !== undefined ? { service } : {}), ...(port !== undefined ? { port } : {}) }) : null;
      // A program that runs once per port keeps an output for each.
      const own = p?.port_range && port !== undefined ? port : undefined;
      const path = p ? R.programPath({ id: String(p.id), channel: 'stderr', lines: LINES, ...(own !== undefined ? { port: own } : {}) }) : null;
      if (!p || !path) return;
      const r = await api.kit('daemon', path, o) as { logs?: unknown } | null;
      const text = HubLogsScrub.stripSnapshot(String(r?.logs || '')).split('\n').filter((x) => x.trim()).slice(-LINES).join('\n');
      if (!ac.signal.aborted) setFound({ id: String(p.id), name: String(p.name), text, ...(own !== undefined ? { port: own } : {}) });
    })().catch(() => { /* the line stands without it */ });
    return () => ac.abort();
  }, [api, service, port]);
  if (!found) return null;
  return (
    <SubSection title={t('wrote.title', { name: found.name })}>
      {found.text ? <CodeBlock code={found.text} label={t('wrote.title', { name: found.name })} wrap lang="ansi" /> : <p className={s.one}>{t('wrote.none', { name: found.name })}</p>}
      <TextButton onPress={() => onOpen(found.id, found.port)}>{t('wrote.open')}</TextButton>
    </SubSection>
  );
}
